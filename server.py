#!/usr/bin/env python3
import json
import os
import urllib.parse
import http.server
import socketserver
import fcntl
from datetime import datetime, timedelta

PORT = 8080
DATA_FILE = 'data.json'
LOCK_FILE = 'data.lock'

class DataLock:
    def __init__(self):
        self.lock_fd = None
    
    def __enter__(self):
        self.lock_fd = open(LOCK_FILE, 'w')
        fcntl.flock(self.lock_fd, fcntl.LOCK_EX)
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        fcntl.flock(self.lock_fd, fcntl.LOCK_UN)
        self.lock_fd.close()
        return False

def load_data():
    if not os.path.exists(DATA_FILE):
        default_data = {
            "bootcamps": [],
            "students": [],
            "submissions": [],
            "certificates": [],
            "refunds": []
        }
        save_data(default_data)
        return default_data
    with open(DATA_FILE, 'r', encoding='utf-8') as f:
        return json.load(f)

def save_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def generate_id():
    return datetime.now().strftime('%Y%m%d%H%M%S%f')

def json_response(handler, data, status=200):
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json; charset=utf-8')
    handler.send_header('Access-Control-Allow-Origin', '*')
    handler.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    handler.send_header('Access-Control-Allow-Headers', 'Content-Type')
    handler.end_headers()
    handler.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

class RequestHandler(http.server.SimpleHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == '/' or path == '/index.html':
            self.path = '/static/index.html'
            return http.server.SimpleHTTPRequestHandler.do_GET(self)
        elif path.startswith('/static/'):
            return http.server.SimpleHTTPRequestHandler.do_GET(self)
        
        data = load_data()
        
        if path == '/api/bootcamps':
            json_response(self, data['bootcamps'])
        elif path.startswith('/api/bootcamps/'):
            bootcamp_id = path.split('/')[-1]
            bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
            if bootcamp:
                json_response(self, bootcamp)
            else:
                json_response(self, {'error': 'Bootcamp not found'}, 404)
        elif path == '/api/students':
            json_response(self, data['students'])
        elif path.startswith('/api/students/'):
            student_id = path.split('/')[-1]
            student = next((s for s in data['students'] if s['id'] == student_id), None)
            if student:
                json_response(self, student)
            else:
                json_response(self, {'error': 'Student not found'}, 404)
        elif path == '/api/submissions':
            json_response(self, data['submissions'])
        elif path.startswith('/api/submissions/'):
            submission_id = path.split('/')[-1]
            submission = next((s for s in data['submissions'] if s['id'] == submission_id), None)
            if submission:
                json_response(self, submission)
            else:
                json_response(self, {'error': 'Submission not found'}, 404)
        elif path == '/api/certificates':
            json_response(self, data['certificates'])
        elif path == '/api/refunds':
            json_response(self, data['refunds'])
        elif path.startswith('/api/scores/anonymous'):
            query = urllib.parse.parse_qs(parsed.query)
            bootcamp_id = query.get('bootcamp_id', [None])[0]
            week = query.get('week', [None])[0]
            
            submissions = data['submissions']
            if bootcamp_id:
                submissions = [s for s in submissions if s['bootcamp_id'] == bootcamp_id]
            if week:
                submissions = [s for s in submissions if s['week_number'] == int(week)]
            
            anonymous_scores = []
            for s in submissions:
                if s['score'] is not None:
                    anonymous_scores.append({
                        'score': s['score'],
                        'feedback': s.get('feedback', ''),
                        'submitted_at': s['submitted_at'],
                        'week_number': s['week_number']
                    })
            
            anonymous_scores.sort(key=lambda x: x['score'], reverse=True)
            json_response(self, anonymous_scores)
        elif path == '/api/leaderboard':
            query = urllib.parse.parse_qs(parsed.query)
            bootcamp_id = query.get('bootcamp_id', [None])[0]
            week = query.get('week', [None])[0]
            
            submissions = data['submissions']
            if bootcamp_id:
                submissions = [s for s in submissions if s['bootcamp_id'] == bootcamp_id]
            if week:
                submissions = [s for s in submissions if s['week_number'] == int(week)]
            
            scored_submissions = [s for s in submissions if s['score'] is not None]
            student_scores = {}
            for s in scored_submissions:
                key = (s['bootcamp_id'], s['student_id'])
                if key not in student_scores:
                    student_scores[key] = 0
                student_scores[key] += s['score']
            
            leaderboard = []
            for (bootcamp_id, student_id), total in student_scores.items():
                student = next((s for s in data['students'] if s['id'] == student_id), None)
                bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
                if student and bootcamp:
                    leaderboard.append({
                        'bootcamp_id': bootcamp_id,
                        'bootcamp_name': bootcamp['name'],
                        'student_id': student_id,
                        'student_name': student['name'],
                        'total_score': total
                    })
            
            leaderboard.sort(key=lambda x: x['total_score'], reverse=True)
            json_response(self, leaderboard)
        elif path.startswith('/api/leaderboard/'):
            bootcamp_id = path.split('/')[-1]
            leaderboard_data = self.calculate_leaderboard(data, bootcamp_id)
            json_response(self, leaderboard_data)
        else:
            json_response(self, {'error': 'Not found'}, 404)

    def calculate_leaderboard(self, data, bootcamp_id):
        bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
        if not bootcamp:
            return []
        
        submissions = [s for s in data['submissions'] if s['bootcamp_id'] == bootcamp_id and s['score'] is not None]
        student_scores = {}
        for s in submissions:
            if s['student_id'] not in student_scores:
                student_scores[s['student_id']] = {'total': 0, 'weeks': {}}
            student_scores[s['student_id']]['total'] += s['score']
            week_num = s['week_number']
            if week_num not in student_scores[s['student_id']]['weeks']:
                student_scores[s['student_id']]['weeks'][week_num] = 0
            student_scores[s['student_id']]['weeks'][week_num] += s['score']
        
        leaderboard = []
        for student_id, scores in student_scores.items():
            student = next((s for s in data['students'] if s['id'] == student_id), None)
            if student:
                leaderboard.append({
                    'student_id': student_id,
                    'student_name': student['name'],
                    'total_score': scores['total'],
                    'weekly_scores': scores['weeks']
                })
        
        leaderboard.sort(key=lambda x: x['total_score'], reverse=True)
        return leaderboard

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        try:
            payload = json.loads(body) if body else {}
        except json.JSONDecodeError:
            payload = {}
        
        data = load_data()

        if path == '/api/bootcamps':
            now = datetime.now()
            bootcamp = {
                'id': generate_id(),
                'name': payload['name'],
                'cycle_weeks': payload['cycle_weeks'],
                'target_audience': payload['target_audience'],
                'fee': payload['fee'],
                'max_students': payload.get('max_students', 30),
                'status': 'pending',
                'students': [],
                'waitlist': [],
                'weeks': [],
                'created_at': now.isoformat()
            }
            for i in range(1, bootcamp['cycle_weeks'] + 1):
                week_start = now + timedelta(weeks=i-1)
                bootcamp['weeks'].append({
                    'week_number': i,
                    'tasks': [],
                    'published': False,
                    'start_date': week_start.isoformat()
                })
            data['bootcamps'].append(bootcamp)
            save_data(data)
            json_response(self, bootcamp, 201)

        elif path.startswith('/api/bootcamps/') and '/tasks' in path:
            parts = path.split('/')
            bootcamp_id = parts[3]
            week_number = int(parts[5])
            bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
            if bootcamp:
                week = next((w for w in bootcamp['weeks'] if w['week_number'] == week_number), None)
                if week:
                    task = {
                        'id': generate_id(),
                        'type': payload['type'],
                        'title': payload['title'],
                        'content': payload.get('content', ''),
                        'url': payload.get('url', ''),
                        'created_at': datetime.now().isoformat()
                    }
                    week['tasks'].append(task)
                    week['published'] = True
                    if bootcamp['status'] == 'pending':
                        bootcamp['status'] = 'active'
                    save_data(data)
                    json_response(self, task, 201)
                else:
                    json_response(self, {'error': 'Week not found'}, 404)
            else:
                json_response(self, {'error': 'Bootcamp not found'}, 404)

        elif path.startswith('/api/bootcamps/') and '/enroll' in path:
            bootcamp_id = path.split('/')[-2]
            bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
            if not bootcamp:
                json_response(self, {'error': 'Bootcamp not found'}, 404)
                return
            
            student = next((s for s in data['students'] if s['email'] == payload['email']), None)
            if not student:
                student = {
                    'id': generate_id(),
                    'name': payload['name'],
                    'email': payload['email'],
                    'created_at': datetime.now().isoformat()
                }
                data['students'].append(student)
            
            bootcamp_student_ids = [s['student_id'] for s in bootcamp['students']]
            waitlist_ids = [s['student_id'] for s in bootcamp['waitlist']]
            
            if student['id'] in bootcamp_student_ids or student['id'] in waitlist_ids:
                json_response(self, {'error': 'Already enrolled or on waitlist'}, 400)
                return
            
            enrollment = {
                'student_id': student['id'],
                'paid': True,
                'amount_paid': bootcamp['fee'],
                'enrolled_at': datetime.now().isoformat()
            }
            
            if len(bootcamp['students']) < bootcamp['max_students']:
                bootcamp['students'].append(enrollment)
                save_data(data)
                json_response(self, {'status': 'enrolled', 'student': student}, 201)
            else:
                bootcamp['waitlist'].append(enrollment)
                save_data(data)
                json_response(self, {'status': 'waitlist', 'student': student}, 201)

        elif path == '/api/submissions':
            submission = {
                'id': generate_id(),
                'bootcamp_id': payload['bootcamp_id'],
                'student_id': payload['student_id'],
                'week_number': payload['week_number'],
                'screenshot_url': payload.get('screenshot_url', ''),
                'code_url': payload.get('code_url', ''),
                'notes': payload.get('notes', ''),
                'score': None,
                'feedback': '',
                'submitted_at': datetime.now().isoformat()
            }
            data['submissions'].append(submission)
            save_data(data)
            json_response(self, submission, 201)

        elif path.startswith('/api/submissions/') and '/grade' in path:
            submission_id = path.split('/')[-2]
            submission = next((s for s in data['submissions'] if s['id'] == submission_id), None)
            if submission:
                submission['score'] = payload['score']
                submission['feedback'] = payload.get('feedback', '')
                submission['graded_at'] = datetime.now().isoformat()
                save_data(data)
                json_response(self, submission)
            else:
                json_response(self, {'error': 'Submission not found'}, 404)

        elif path.startswith('/api/bootcamps/') and '/refund' in path:
            bootcamp_id = path.split('/')[-2]
            student_id = payload['student_id']
            
            with DataLock():
                data = load_data()
                bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
                if not bootcamp:
                    json_response(self, {'error': 'Bootcamp not found'}, 404)
                    return
                
                enrollment = next((s for s in bootcamp['students'] if s['student_id'] == student_id), None)
                if not enrollment:
                    json_response(self, {'error': 'Student not enrolled'}, 404)
                    return
                
                if bootcamp['status'] == 'pending':
                    refund_amount = bootcamp['fee']
                else:
                    now = datetime.now()
                    not_started_weeks = 0
                    for week in bootcamp['weeks']:
                        week_start = datetime.fromisoformat(week['start_date'])
                        if now < week_start:
                            not_started_weeks += 1
                    refund_amount = int(bootcamp['fee'] * (not_started_weeks / bootcamp['cycle_weeks']))
                
                refund = {
                    'id': generate_id(),
                    'bootcamp_id': bootcamp_id,
                    'student_id': student_id,
                    'amount': refund_amount,
                    'reason': payload.get('reason', ''),
                    'processed_at': datetime.now().isoformat()
                }
                data['refunds'].append(refund)
                
                bootcamp['students'] = [s for s in bootcamp['students'] if s['student_id'] != student_id]
                
                waitlist_updated = 0
                if bootcamp['waitlist'] and len(bootcamp['students']) < bootcamp['max_students']:
                    sorted_waitlist = sorted(bootcamp['waitlist'], key=lambda x: x['enrolled_at'])
                    next_enrollment = sorted_waitlist[0]
                    bootcamp['waitlist'] = [e for e in bootcamp['waitlist'] if e['student_id'] != next_enrollment['student_id']]
                    bootcamp['students'].append(next_enrollment)
                    waitlist_updated = 1
                
                save_data(data)
                
                result = {
                    **refund,
                    'waitlist_updated': waitlist_updated,
                    'promoted_student_id': next_enrollment['student_id'] if waitlist_updated else None
                }
                json_response(self, result, 201)

        elif path.startswith('/api/bootcamps/') and '/certificate' in path:
            bootcamp_id = path.split('/')[-2]
            bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
            if not bootcamp:
                json_response(self, {'error': 'Bootcamp not found'}, 404)
                return
            
            student_id = payload['student_id']
            max_score = bootcamp['cycle_weeks'] * 100
            passing_score = int(max_score * 0.6)
            
            student_submissions = [
                s for s in data['submissions']
                if s['bootcamp_id'] == bootcamp_id and s['student_id'] == student_id and s['score'] is not None
            ]
            total_score = sum(s['score'] for s in student_submissions)
            
            if total_score < passing_score:
                json_response(self, {'error': 'Score below passing threshold', 'total_score': total_score, 'passing_score': passing_score}, 400)
                return
            
            certificate = {
                'id': generate_id(),
                'bootcamp_id': bootcamp_id,
                'bootcamp_name': bootcamp['name'],
                'student_id': student_id,
                'student_name': payload['student_name'],
                'total_score': total_score,
                'max_score': max_score,
                'issued_at': datetime.now().isoformat()
            }
            data['certificates'].append(certificate)
            save_data(data)
            json_response(self, certificate, 201)

        elif path.startswith('/api/bootcamps/') and '/complete' in path:
            bootcamp_id = path.split('/')[-1]
            bootcamp = next((b for b in data['bootcamps'] if b['id'] == bootcamp_id), None)
            if bootcamp:
                bootcamp['status'] = 'completed'
                save_data(data)
                json_response(self, bootcamp)
            else:
                json_response(self, {'error': 'Bootcamp not found'}, 404)

        else:
            json_response(self, {'error': 'Not found'}, 404)

    def do_PUT(self):
        self.do_POST()

    def do_DELETE(self):
        json_response(self, {'error': 'Method not allowed'}, 405)

    def log_message(self, format, *args):
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {format % args}")

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with socketserver.TCPServer(("", PORT), RequestHandler) as httpd:
        print(f"Server running at http://localhost:{PORT}")
        print(f"Data file: {os.path.abspath(DATA_FILE)}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")
