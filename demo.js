'use strict';

window.Demo = {
  attendanceQr: 'CAMPUS-DESK-DEMO:ATTENDANCE-01',
  profile: {firstName: 'Alex', lastName: 'Morgan', role: 'student', depart: 'Computer Science', studyYear: '4'},
  courses: [
    {id: '20', name: 'Cloud Computing', teacher: 'Morgan Price', scores: [88, 94, null], group: 'CS-4B'},
    {id: '21', name: 'Deep Learning', teacher: 'Robin Vale', scores: [91, 85, 92], group: 'CS-4A'},
    {id: '22', name: 'Theory of Computation', teacher: 'Cameron Ford', scores: [83, null, 90], group: 'CS-4B'},
    {id: '23', name: 'Software Project Management', teacher: 'Taylor Quinn', scores: [90, 93, null], group: 'CS-4C'},
    {id: '24', name: 'Graduation Project', teacher: 'Jamie Ellis', scores: [null, null, null], group: 'CS-4A'},
    {id: '25', name: 'Entrepreneurship', teacher: 'Sam Lee', scores: [95, 87, 92], group: 'CS-4C'},
  ],
  async get(path) {
    const url = new URL(path, 'https://example.invalid');
    const query = url.searchParams;
    switch (url.pathname) {
      case '/users/current': return this.profile;
      case '/schedule/list': return this.schedule(Number(query.get('beginTime')), Number(query.get('endTime')));
      case '/gradebook/semesters-list':
        return this.semesters().map(entry => ({semester_id: entry.id, semester_name: entry.name, status: 1}));
      case '/semester/semester-list': return this.semesters();
      case '/gradebook/gradebook-data': return this.gradebook(query.get('semester_id'));
      case '/transcript/learner': return {transcript: {gpa: '3.72', ects: '180', ects_all: '240'}};
      case '/homework/list':
        return {count_items: 2, count_pages: 1, data: [
          {homework_working_id: 70, theme_name: 'Deploy a container service', subject: 'Cloud Computing', date_off: this.timestamp(2), status_name: 'Assigned'},
          {homework_working_id: 71, theme_name: 'Compare two classifiers', subject: 'Deep Learning', date_off: this.timestamp(5), status_name: 'In progress'},
        ]};
      case '/homework/info':
        return {homework_learner: {theme_name: query.get('homework_working_id') === '70' ? 'Deploy a container service' : 'Compare two classifiers', theme_description: 'Use the course materials to prepare your work. Review the assignment requirements before submitting.'}};
      case '/blog/list':
        return {result: [
          {id: 1, meta_title: 'Spring elective registration', meta_description: 'Browse the upcoming electives and note the registration dates before choosing a module.', publication: this.timestamp(-1)},
          {id: 2, meta_title: 'Career centre workshops', meta_description: 'The career centre is offering resume reviews and interview practice this month.', publication: this.timestamp(-3)},
        ]};
      case '/notification/count': return {all_notification: 2};
      case '/notification/list': return [{title: 'Library hours', message: 'The campus library is open until 8 pm this week.'}];
      case '/learner-request/list-request': return {count_all: 0, result: []};
      case '/learner-service/list': return [{id: 1, name: 'Enrollment letter', description: 'Request confirmation of enrollment.'}, {id: 2, name: 'Transcript copy', description: 'Request an official copy of your academic record.'}];
      case '/landing/my-landing': return [{id: 1, name: 'Academic Writing Essentials'}, {id: 2, name: 'Introduction to Data Ethics'}];
      default: return [];
    }
  },
  classroom(path) {
    const day = offset => {
      const date = new Date(Date.now() + offset * 86400000);
      return {year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate()};
    };
    if (path.startsWith('/v1/courses?')) return {courses: [{id: '1', name: 'Cloud Computing'}]};
    if (path.includes('studentSubmissions')) {
      return {studentSubmissions: [{courseWorkId: 'c', state: 'RETURNED', assignedGrade: 18}]};
    }
    return {courseWork: [
      {id: 'a', title: 'Container lab report', dueDate: day(2), dueTime: {hours: 18, minutes: 59}},
      {id: 'b', title: 'Reading reflection', dueDate: day(-3)},
      {id: 'c', title: 'Networking quiz', maxPoints: 20, dueDate: day(-6)},
    ]};
  },
  timestamp(offset = 0) {
    return Math.floor(Date.now() / 1000) + offset * 86400;
  },
  semesters() {
    const now = new Date();
    const year = now.getFullYear();
    return [
      {id: '100', name: `Spring ${year - 1}`},
      {id: '101', name: `Fall ${year - 1}`},
      {id: '102', name: now.getMonth() >= 6 ? `Fall ${year}` : `Spring ${year}`},
    ];
  },
  gradebook(semester) {
    const current = semester === '102';
    return {resultSubjects: Object.fromEntries(this.courses.slice(0, current ? 6 : 4).map(course => {
      const marks = course.scores.filter(value => value != null);
      const finalMark = current ? false : {mark: marks[0] || 90};
      return [course.id, {
        subject: {name: course.name, employee: {'1': course.teacher}},
        events: course.scores.map((mark, index) => ({
          id: index + 1, lesson_num: index + 1, lesson_type_name: index === 1 ? 'Lab' : 'Lecture',
          time: index === 2 ? null : this.timestamp(-index - 2), mark, stream_name: course.group,
          status: index === 1 ? 4 : index === 2 ? 0 : 1,
        })),
        final_grade: finalMark,
        rk: marks.length ? [{mark: marks[0]}] : [],
        examSubject: current ? false : {mark: marks[1] ?? 90},
        rd: marks.length ? {mark: Math.round(marks.reduce((sum, mark) => sum + mark, 0) / marks.length)} : false,
        admit: {absence_count_all: marks.length ? 1 : 0, absence_count_no_reason: 0, lessons_count: 3, allPercent: marks.length ? 33 : 0},
      }];
    }))};
  },
  schedule(start, end) {
    const days = [];
    for (let seconds = start; seconds <= end; seconds += 86400) {
      const date = utcDate(campusDate(new Date(seconds * 1000)));
      const index = (date.getUTCDay() + 6) % 7;
      const courses = index < 5 ? [this.courses[index], this.courses[(index + 2) % 6]] : [];
      days.push({
        day: date.toISOString().slice(0, 10),
        events: courses.map((course, order) => ({
          id: `${seconds}-${order}`, begin_time: order === 0 ? '10:00:00' : '13:30:00',
          end_time: order === 0 ? '11:30:00' : '15:00:00', subject: {name: course.name},
          subjectType: {name: order === 0 ? 'Lecture' : 'Seminar'}, auditorium: {aud_num: order === 0 ? 'B204' : 'A108'},
        })),
      });
    }
    return days;
  },
};
