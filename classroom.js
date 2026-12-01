'use strict';

// Turns Google Classroom responses into tasks. No page code here, so node can test it.
window.Classroom = (() => {
  const handedIn = new Set(['TURNED_IN', 'RETURNED']);

  function due(work) {
    const date = work.dueDate;
    if (!date?.year) return null;
    const time = work.dueTime;
    // Google sends UTC and leaves out fields that are zero.
    return new Date(Date.UTC(date.year, date.month - 1, date.day,
      time ? time.hours || 0 : 23, time ? time.minutes || 0 : 59));
  }
  function merge(course, work, submissions) {
    const mine = new Map(submissions.map(item => [item.courseWorkId, item]));
    return work.map(item => {
      const submission = mine.get(item.id);
      const grade = Number.isFinite(submission?.assignedGrade) ? submission.assignedGrade : null;
      return {
        course: course.name || 'Course', title: item.title || 'Task', due: due(item), grade,
        max: item.maxPoints ?? null, link: item.alternateLink || '',
        done: grade !== null || handedIn.has(submission?.state),
      };
    });
  }
  function deadlines(tasks, now = new Date()) {
    const open = tasks.filter(task => !task.done);
    return {
      upcoming: open.filter(task => task.due && task.due >= now).sort((a, b) => a.due - b.due),
      missing: open.filter(task => task.due && task.due < now).sort((a, b) => b.due - a.due),
      undated: open.filter(task => !task.due),
    };
  }
  function graded(tasks) {
    return tasks.filter(task => task.grade !== null)
      .sort((a, b) => a.course.localeCompare(b.course) || (b.due || 0) - (a.due || 0));
  }
  async function pages(get, path, key) {
    const all = [];
    let token = '';
    do {
      const data = await get(token ? `${path}&pageToken=${encodeURIComponent(token)}` : path);
      all.push(...(data?.[key] || []));
      token = data?.nextPageToken || '';
    } while (token);
    return all;
  }
  async function load(get) {
    const courses = await pages(get, '/v1/courses?studentId=me&courseStates=ACTIVE&pageSize=100', 'courses');
    const results = await Promise.allSettled(courses.map(async course => {
      const base = `/v1/courses/${course.id}/courseWork`;
      const [work, submissions] = await Promise.all([
        pages(get, `${base}?pageSize=100`, 'courseWork'),
        pages(get, `${base}/-/studentSubmissions?userId=me&pageSize=100`, 'studentSubmissions'),
      ]);
      return merge(course, work, submissions);
    }));
    // One closed course must not hide the others, but a lost sign-in or a total failure must show.
    const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
    const fatal = errors.find(error => error.status === 401) || (errors.length === courses.length ? errors[0] : null);
    if (fatal) throw fatal;
    return {tasks: results.flatMap(result => result.value || []), failed: errors.length};
  }
  return {due, merge, deadlines, graded, load};
})();
