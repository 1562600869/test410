const API_BASE = '/api';

async function request(url, options = {}) {
    const response = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options
    });
    const data = await response.json();
    if (!response.ok) {
        alert(data.error || '请求失败');
        throw new Error(data.error || 'Request failed');
    }
    return data;
}

function showModal(content) {
    const modal = document.getElementById('modal');
    const modalBody = document.getElementById('modal-body');
    modalBody.innerHTML = content;
    modal.classList.remove('hidden');
}

function closeModal() {
    document.getElementById('modal').classList.add('hidden');
}

document.querySelector('.close').addEventListener('click', closeModal);
document.getElementById('modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
});

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(tab).classList.add('active');
        
        if (tab === 'bootcamps') loadBootcamps();
        if (tab === 'students') { loadBootcampSelects(); loadStudents(); }
        if (tab === 'tasks') { loadBootcampSelects(); loadTasks(); }
        if (tab === 'submissions') { loadBootcampSelects(); loadSubmissions(); }
        if (tab === 'leaderboard') { loadBootcampSelects(); loadLeaderboard(); }
        if (tab === 'certificates') { loadBootcampSelects(); loadCertificates(); }
    });
});

async function loadBootcamps() {
    const bootcamps = await request(`${API_BASE}/bootcamps`);
    const container = document.getElementById('bootcamp-list');
    
    if (bootcamps.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无训练营，点击上方创建</div>';
        return;
    }
    
    container.innerHTML = bootcamps.map(b => {
        const statusBadge = {
            'pending': '<span class="badge badge-pending">未开营</span>',
            'active': '<span class="badge badge-active">进行中</span>',
            'completed': '<span class="badge badge-completed">已结营</span>'
        }[b.status] || '';
        
        const weeksHtml = b.weeks.filter(w => w.tasks.length > 0).map(w => `
            <div class="week-tasks">
                <h4>第${w.week_number}周 ${w.published ? '✓' : ''}</h4>
                ${w.tasks.map(t => `
                    <div class="task-item">
                        <strong>[${t.type === 'problem' ? '编程题' : t.type === 'reading' ? '阅读' : '视频'}]</strong>
                        ${t.title}
                        ${t.url ? `<a href="${t.url}" target="_blank">🔗</a>` : ''}
                    </div>
                `).join('')}
            </div>
        `).join('');
        
        return `
            <div class="card">
                <span class="id">${b.id}</span>
                <h3>${b.name}</h3>
                ${statusBadge}
                <p>周期: ${b.cycle_weeks}周 | 目标: ${b.target_audience}</p>
                <p>费用: ${b.fee}分 (¥${(b.fee/100).toFixed(2)}) | 最大人数: ${b.max_students}</p>
                <p>已报名: ${b.students.length}人 | 候补: ${b.waitlist.length}人</p>
                ${b.students.length > 0 ? `
                    <p><strong>报名学员:</strong> ${b.students.map(s => s.student_id).join(', ')}</p>
                ` : ''}
                ${weeksHtml}
                <div class="actions">
                    ${b.status !== 'completed' ? `
                        <button class="btn btn-primary btn-sm" onclick="completeBootcamp('${b.id}')">标记结营</button>
                    ` : ''}
                    <button class="btn btn-sm" onclick="showBootcampDetail('${b.id}')">查看详情</button>
                </div>
            </div>
        `;
    }).join('');
}

async function showBootcampDetail(id) {
    const bootcamp = await request(`${API_BASE}/bootcamps/${id}`);
    const students = await request(`${API_BASE}/students`);
    const studentMap = {};
    students.forEach(s => studentMap[s.id] = s);
    
    const enrolledStudents = bootcamp.students.map(e => {
        const s = studentMap[e.student_id];
        return s ? `${s.name} (${s.email})` : e.student_id;
    }).join('<br>') || '无';
    
    const waitlistStudents = bootcamp.waitlist.map(e => {
        const s = studentMap[e.student_id];
        return s ? `${s.name} (${s.email})` : e.student_id;
    }).join('<br>') || '无';
    
    showModal(`
        <h2>${bootcamp.name}</h2>
        <p><strong>ID:</strong> ${bootcamp.id}</p>
        <p><strong>状态:</strong> ${bootcamp.status}</p>
        <p><strong>周期:</strong> ${bootcamp.cycle_weeks}周</p>
        <p><strong>目标人群:</strong> ${bootcamp.target_audience}</p>
        <p><strong>费用:</strong> ${bootcamp.fee}分</p>
        <h3>已报名学员 (${bootcamp.students.length}/${bootcamp.max_students})</h3>
        <p>${enrolledStudents}</p>
        <h3>候补名单 (${bootcamp.waitlist.length})</h3>
        <p>${waitlistStudents}</p>
    `);
}

async function completeBootcamp(id) {
    if (confirm('确定要标记此训练营为已结营吗？')) {
        await request(`${API_BASE}/bootcamps/${id}/complete`, { method: 'POST' });
        loadBootcamps();
    }
}

async function loadStudents() {
    const students = await request(`${API_BASE}/students`);
    const container = document.getElementById('student-list');
    
    if (students.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无学员</div>';
        return;
    }
    
    container.innerHTML = students.map(s => `
        <div class="card">
            <span class="id">${s.id}</span>
            <h3>${s.name}</h3>
            <p>邮箱: ${s.email}</p>
            <p>注册时间: ${new Date(s.created_at).toLocaleString()}</p>
        </div>
    `).join('');
}

async function loadBootcampSelects() {
    const bootcamps = await request(`${API_BASE}/bootcamps`);
    const selects = [
        'enroll-bootcamp', 'refund-bootcamp', 'task-bootcamp',
        'submission-bootcamp', 'filter-bootcamp', 'leaderboard-bootcamp',
        'certificate-bootcamp'
    ];
    
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            const currentValue = select.value;
            const includeAll = ['filter-bootcamp', 'leaderboard-bootcamp'].includes(selectId);
            select.innerHTML = (includeAll ? '<option value="">全部</option>' : '') +
                bootcamps.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
            if (currentValue) select.value = currentValue;
        }
    });
    
    const weekSelects = ['task-week', 'submission-week', 'filter-week', 'leaderboard-week'];
    weekSelects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            const bootcampSelectId = selectId.replace('-week', '-bootcamp');
            const bootcampSelect = document.getElementById(bootcampSelectId);
            if (bootcampSelect) {
                bootcampSelect.addEventListener('change', () => updateWeekSelect(selectId, bootcampSelect.value));
                updateWeekSelect(selectId, bootcampSelect.value);
            }
        }
    });
}

async function updateWeekSelect(selectId, bootcampId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    
    if (!bootcampId) {
        select.innerHTML = '<option value="">全部周</option>';
        return;
    }
    
    const bootcamp = await request(`${API_BASE}/bootcamps/${bootcampId}`);
    const includeAll = ['filter-week', 'leaderboard-week'].includes(selectId);
    
    select.innerHTML = (includeAll ? '<option value="">全部周</option>' : '') +
        bootcamp.weeks.map(w => `<option value="${w.week_number}">第${w.week_number}周</option>`).join('');
}

async function loadTasks() {
    const bootcamps = await request(`${API_BASE}/bootcamps`);
    const container = document.getElementById('task-list');
    
    let allTasks = [];
    bootcamps.forEach(b => {
        b.weeks.forEach(w => {
            w.tasks.forEach(t => {
                allTasks.push({ ...t, bootcamp_id: b.id, bootcamp_name: b.name, week_number: w.week_number });
            });
        });
    });
    
    if (allTasks.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无任务</div>';
        return;
    }
    
    container.innerHTML = allTasks.map(t => `
        <div class="card">
            <span class="id">${t.id}</span>
            <h3>${t.title}</h3>
            <p><span class="badge badge-active">${t.type === 'problem' ? '编程题' : t.type === 'reading' ? '阅读' : '视频'}</span></p>
            <p>训练营: ${t.bootcamp_name} | 第${t.week_number}周</p>
            ${t.content ? `<p>${t.content}</p>` : ''}
            ${t.url ? `<p><a href="${t.url}" target="_blank">${t.url}</a></p>` : ''}
        </div>
    `).join('');
}

async function loadSubmissions() {
    const submissions = await request(`${API_BASE}/submissions`);
    const students = await request(`${API_BASE}/students`);
    const bootcamps = await request(`${API_BASE}/bootcamps`);
    
    const studentMap = {};
    students.forEach(s => studentMap[s.id] = s);
    
    const bootcampMap = {};
    bootcamps.forEach(b => bootcampMap[b.id] = b);
    
    const filterBootcamp = document.getElementById('filter-bootcamp').value;
    const filterWeek = document.getElementById('filter-week').value;
    
    let filtered = submissions;
    if (filterBootcamp) filtered = filtered.filter(s => s.bootcamp_id === filterBootcamp);
    if (filterWeek) filtered = filtered.filter(s => s.week_number === parseInt(filterWeek));
    
    const container = document.getElementById('submission-list');
    
    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无提交</div>';
        return;
    }
    
    container.innerHTML = filtered.map(s => {
        const student = studentMap[s.student_id];
        const bootcamp = bootcampMap[s.bootcamp_id];
        const studentName = student ? student.name : s.student_id;
        const bootcampName = bootcamp ? bootcamp.name : s.bootcamp_id;
        
        return `
            <div class="submission-card">
                <span class="id">${s.id}</span>
                <h3>${bootcampName} - 第${s.week_number}周</h3>
                <p>学员: ${studentName} (${s.student_id})</p>
                ${s.screenshot_url ? `<p>截图: <a href="${s.screenshot_url}" target="_blank">${s.screenshot_url}</a></p>` : ''}
                ${s.code_url ? `<p>代码: <a href="${s.code_url}" target="_blank">${s.code_url}</a></p>` : ''}
                ${s.notes ? `<p>说明: ${s.notes}</p>` : ''}
                <p>提交时间: ${new Date(s.submitted_at).toLocaleString()}</p>
                
                ${s.score !== null ? `
                    <div class="score-display">得分: ${s.score}/100</div>
                    ${s.feedback ? `<p><strong>点评:</strong> ${s.feedback}</p>` : ''}
                ` : `
                    <div class="grade-form">
                        <div class="form-row">
                            <label>打分 (1-100):
                                <input type="number" id="score-${s.id}" min="1" max="100" value="80">
                            </label>
                        </div>
                        <div class="form-row">
                            <label>点评:
                                <textarea id="feedback-${s.id}" rows="2"></textarea>
                            </label>
                        </div>
                        <button class="btn btn-primary btn-sm" onclick="gradeSubmission('${s.id}')">提交打分</button>
                    </div>
                `}
            </div>
        `;
    }).join('');
    
    let url = `${API_BASE}/scores/anonymous`;
    const params = [];
    if (filterBootcamp) params.push(`bootcamp_id=${filterBootcamp}`);
    if (filterWeek) params.push(`week=${filterWeek}`);
    if (params.length > 0) url += '?' + params.join('&');
    
    const anonymousScores = await request(url);
    
    if (anonymousScores.length > 0) {
        const scores = anonymousScores.map(s => s.score);
        container.innerHTML += `
            <div class="panel" style="margin-top: 24px;">
                <h3>匿名评分统计 (学员可见)</h3>
                <p>共 ${anonymousScores.length} 份已评分提交</p>
                <p>平均分: ${(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)}</p>
                <p>最低分: ${Math.min(...scores)}</p>
                <p>最高分: ${Math.max(...scores)}</p>
                <h4>所有分数 (匿名):</h4>
                <p>${scores.sort((a, b) => b - a).join(', ')}</p>
            </div>
        `;
    }
}

async function gradeSubmission(id) {
    const score = parseInt(document.getElementById(`score-${id}`).value);
    const feedback = document.getElementById(`feedback-${id}`).value;
    
    if (score < 1 || score > 100) {
        alert('分数必须在1-100之间');
        return;
    }
    
    await request(`${API_BASE}/submissions/${id}/grade`, {
        method: 'POST',
        body: JSON.stringify({ score, feedback })
    });
    
    loadSubmissions();
}

async function loadLeaderboard() {
    const bootcampId = document.getElementById('leaderboard-bootcamp').value;
    const week = document.getElementById('leaderboard-week').value;
    
    let url = `${API_BASE}/leaderboard`;
    const params = [];
    if (bootcampId) params.push(`bootcamp_id=${bootcampId}`);
    if (week) params.push(`week=${week}`);
    if (params.length > 0) url += '?' + params.join('&');
    
    const leaderboard = await request(url);
    const container = document.getElementById('leaderboard-content');
    
    if (leaderboard.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无排名数据</div>';
        return;
    }
    
    container.innerHTML = `
        <table class="leaderboard-table">
            <thead>
                <tr>
                    <th>排名</th>
                    <th>训练营</th>
                    <th>学员</th>
                    <th>总得分</th>
                </tr>
            </thead>
            <tbody>
                ${leaderboard.map((entry, index) => `
                    <tr>
                        <td class="rank-${index + 1}">
                            ${index + 1}${index < 3 ? ' 🥇🥈🥉'.split(' ')[index] : ''}
                        </td>
                        <td>${entry.bootcamp_name}</td>
                        <td>${entry.student_name}</td>
                        <td><strong>${entry.total_score}</strong></td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

async function loadCertificates() {
    const certificates = await request(`${API_BASE}/certificates`);
    const container = document.getElementById('certificate-list');
    
    if (certificates.length === 0) {
        container.innerHTML = '<div class="empty-state">暂无证书</div>';
        return;
    }
    
    container.innerHTML = certificates.map(c => `
        <div class="card certificate">
            <h3>🏆 结营证书</h3>
            <div class="cert-name">${c.student_name}</div>
            <p>已完成 ${c.bootcamp_name}</p>
            <div class="cert-score">总分: ${c.total_score}/${c.max_score}</div>
            <p>证书编号: ${c.id}</p>
            <p>颁发日期: ${new Date(c.issued_at).toLocaleDateString()}</p>
        </div>
    `).join('');
}

document.getElementById('bootcamp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    data.cycle_weeks = parseInt(data.cycle_weeks);
    data.fee = parseInt(data.fee);
    data.max_students = parseInt(data.max_students);
    
    await request(`${API_BASE}/bootcamps`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadBootcamps();
    loadBootcampSelects();
    alert('训练营创建成功！');
});

document.getElementById('enroll-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    
    const result = await request(`${API_BASE}/bootcamps/${data.bootcamp_id}/enroll`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadBootcamps();
    loadStudents();
    
    if (result.status === 'waitlist') {
        alert('报名成功！训练营已满，您已进入候补名单。学员ID: ' + result.student.id);
    } else {
        alert('报名成功！学员ID: ' + result.student.id + ' (请妥善保存此ID用于提交作业)');
    }
});

document.getElementById('refund-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    
    const refund = await request(`${API_BASE}/bootcamps/${data.bootcamp_id}/refund`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadBootcamps();
    alert(`退款处理成功！退款金额: ${refund.amount}分 (¥${(refund.amount/100).toFixed(2)})`);
});

document.getElementById('task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    data.week_number = parseInt(data.week_number);
    
    await request(`${API_BASE}/bootcamps/${data.bootcamp_id}/weeks/${data.week_number}/tasks`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadBootcamps();
    loadTasks();
    alert('任务发布成功！');
});

document.getElementById('submission-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    data.week_number = parseInt(data.week_number);
    
    await request(`${API_BASE}/submissions`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadSubmissions();
    alert('作业提交成功！');
});

document.getElementById('certificate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    
    const certificate = await request(`${API_BASE}/bootcamps/${data.bootcamp_id}/certificate`, {
        method: 'POST',
        body: JSON.stringify(data)
    });
    
    e.target.reset();
    loadCertificates();
    showModal(`
        <div class="certificate">
            <h3>🏆 证书生成成功！</h3>
            <div class="cert-name">${certificate.student_name}</div>
            <p>已完成 ${certificate.bootcamp_name}</p>
            <div class="cert-score">总分: ${certificate.total_score}/${certificate.max_score}</div>
            <p>证书编号: ${certificate.id}</p>
            <p>颁发日期: ${new Date(certificate.issued_at).toLocaleDateString()}</p>
        </div>
    `);
});

document.getElementById('filter-bootcamp').addEventListener('change', loadSubmissions);
document.getElementById('filter-week').addEventListener('change', loadSubmissions);
document.getElementById('refresh-leaderboard').addEventListener('click', loadLeaderboard);
document.getElementById('leaderboard-bootcamp').addEventListener('change', loadLeaderboard);
document.getElementById('leaderboard-week').addEventListener('change', loadLeaderboard);

loadBootcamps();
loadBootcampSelects();
