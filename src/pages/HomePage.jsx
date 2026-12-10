import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PushManager from '../components/PushManager.jsx';
import YearEndBanner from '../components/YearEndBanner.jsx';
import InstallPrompt from '../components/InstallPrompt.jsx';

// ─── Module definitions grouped by purpose ───────────────────────────────────

const groups = [
  {
    id: 'daily',
    label: 'Daily Work',
    roles: ['teacher', 'head'],
    items: [
      { id: 'attendance', label: 'Attendance', icon: '📋', desc: 'Mark and track daily student attendance', color: '#7B4F9B', route: '/teacher/attendance', roles: ['teacher', 'head'] },
      { id: 'exams', label: 'CAT Scoring', icon: '📝', desc: 'Enter CAT scores for your class', color: '#2E7D32', route: '/exams', roles: ['teacher', 'head'] },
      { id: 'lesson-plans', label: 'Lesson Plans', icon: '📖', desc: 'Plan and organize your lessons', color: '#E65100', route: '/lesson-plans', roles: ['teacher', 'head'] },
      { id: 'competency-ratings', label: 'Competency Ratings', icon: '⭐', desc: 'Rate CBC core competencies and values', color: '#7B4F9B', route: '/competency-ratings', roles: ['teacher', 'head'] },
    ]
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    roles: ['teacher', 'head'],
    items: [
      { id: 'class-report', label: 'Class Report', icon: '📑', desc: 'Per-session CBC performance for your class', color: '#00695C', route: '/class-report', roles: ['teacher', 'head'] },
      { id: 'analytics', label: 'Attendance Analytics', icon: '📈', desc: 'Attendance trends and daily insights', color: '#0EA5E9', route: '/analytics', roles: ['teacher', 'head'] },
      { id: 'level-distribution', label: 'Level Distribution', icon: '📊', desc: 'EE / ME / AE / BE spread across classes', color: '#1565C0', route: '/level-distribution', roles: ['teacher', 'head'] },
      { id: 'strand-performance', label: 'Strand Performance', icon: '🧬', desc: 'Formative strand & sub-strand results', color: '#6A1B9A', route: '/strand-performance', roles: ['teacher', 'head'] },
    ]
  },
  {
    id: 'management',
    label: 'School Management',
    roles: ['head'],
    items: [
      { id: 'teachers', label: 'Staff', icon: '👥', desc: 'Manage teachers, bursars and class assignments', color: '#2563EB', route: '/school-head', roles: ['head'] },
      { id: 'students', label: 'Students', icon: '🎒', desc: 'View, add and promote students', color: '#7B4F9B', route: '/students', roles: ['head'] },
      { id: 'parents', label: 'Parents & Contacts', icon: '👪', desc: 'Manage parent emails and send Parent Portal links', color: '#7B4F9B', route: '/parents', roles: ['head'] },
      { id: 'classes', label: 'Classes', icon: '🏫', desc: 'Manage class levels and streams', color: '#0277BD', route: '/classes', roles: ['head'] },
      { id: 'cat-management', label: 'CAT Sessions', icon: '🗂️', desc: 'Create sessions, subjects and sub-areas', color: '#4A148C', route: '/cat-management', roles: ['head'] },
      { id: 'fees', label: 'Fee Structure', icon: '💰', desc: 'Set up fees and track collections', color: '#059669', route: '/fees', roles: ['head'] },
      { id: 'promotion', label: 'Promotion', icon: '🎓', desc: 'Promote or graduate students', color: '#2E7D32', route: '/promotion', roles: ['head'] },
    ]
  },
  {
    id: 'settings',
    label: 'Setup & Settings',
    roles: ['head'],
    items: [
      { id: 'school-terms', label: 'School Terms', icon: '📅', desc: 'Set term dates for reports & subscriptions', color: '#0277BD', route: '/school-terms', roles: ['head'] },
      { id: 'help', label: 'Help', icon: '❓', desc: 'Get help and contact support', color: '#6B7280', route: '/help', roles: ['teacher', 'head'] },
    ]
  },
];

// Help is always visible for teachers in their own implicit group
const teacherExtraItems = [
  { id: 'help', label: 'Help', icon: '❓', desc: 'Get help and contact support', color: '#6B7280', route: '/help', roles: ['teacher', 'head'] },
];

function ModuleButton({ m, navigate }) {
  return (
    <button
      key={m.id}
      onClick={() => navigate(m.route)}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        backgroundColor: '#fff', border: 'none', borderRadius: 12,
        padding: '13px 12px', textAlign: 'left', cursor: 'pointer',
        boxShadow: '0 1px 3px rgba(0,0,0,0.06)', transition: 'all 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 3px 10px rgba(0,0,0,0.1)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)'; e.currentTarget.style.transform = ''; }}
    >
      <div style={{
        width: 40, height: 40, borderRadius: 10, backgroundColor: m.color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 20, flexShrink: 0,
      }}>{m.icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1a1a1a' }}>{m.label}</div>
        <div style={{ fontSize: 11, color: '#888', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.desc}</div>
      </div>
    </button>
  );
}


function AccordionSections({ sections, navigate }) {
  const [openSection, setOpenSection] = useState(sections[0]?.id || null);

  return (
    <div>
      {sections.map(section => {
        const isOpen = openSection === section.id;
        return (
          <section key={section.id} style={{ marginBottom: 12, background: '#fff', border: '1px solid #E8E8ED', borderRadius: 13, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`home-menu-${section.id}`}
              onClick={() => setOpenSection(current => current === section.id ? null : section.id)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '15px 16px', border: 'none', background: isOpen ? '#FAF8FC' : '#fff', textAlign: 'left', cursor: 'pointer' }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 750, color: '#51485B' }}>{section.title}</span>
                <span style={{ display: 'block', fontSize: 11, color: '#89838F', marginTop: 3 }}>{section.description}</span>
              </span>
              <span aria-hidden="true" style={{ color: '#7B4F9B', fontSize: 20, fontWeight: 700, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>⌄</span>
            </button>
            {isOpen && (
              <div id={`home-menu-${section.id}`} style={{ padding: '0 12px 12px' }}>
                {section.id === 'reports' ? (
                  <div style={{ border: '1px solid #EEEAF1', borderRadius: 10, overflow: 'hidden' }}>
                    {section.items.map((item, index) => (
                      <React.Fragment key={item.id}>
                        <button type="button" onClick={() => navigate(item.route)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 13, padding: '14px 12px', border: 'none', background: '#fff', textAlign: 'left', cursor: 'pointer' }}>
                          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#F1EDF6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, flexShrink: 0 }}>{item.icon}</span>
                          <span style={{ minWidth: 0, flex: 1 }}>
                            <span style={{ display: 'block', fontSize: 13, fontWeight: 650, color: '#292631' }}>{item.label}</span>
                            <span style={{ display: 'block', fontSize: 11, color: '#89838F', marginTop: 3 }}>{item.desc}</span>
                          </span>
                          <span style={{ color: '#A19AA9', fontSize: 19 }}>›</span>
                        </button>
                        {index < section.items.length - 1 && <div style={{ height: 1, background: '#EEEAF1', marginLeft: 12 }} />}
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: 9 }}>
                    {section.items.map(item => <ModuleButton key={item.id} m={item} navigate={navigate} />)}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function HeadteacherHome({ navigate, schoolId, handleLogout }) {
  const quickActions = [
    { label: 'Register students', description: 'Add one student or import a class list', icon: '🎒', route: '/students', color: '#6D4290' },
    { label: 'Parent contacts', description: 'Manage parent emails and send Parent Portal links', icon: '👪', route: '/parents', color: '#7B4F9B' },
    { label: 'Record attendance', description: 'Open the daily class register', icon: '📋', route: '/teacher/attendance', color: '#256D5A' },
    { label: 'Enter CAT scores', description: 'Record learner assessment results', icon: '📝', route: '/exams', color: '#B66A18' },
    { label: 'Manage staff', description: 'Teachers, bursars and class assignments', icon: '👥', route: '/school-head', color: '#2864A5' },
  ];

  const headteacherSections = [
    { id: 'learners', title: 'Learners & classes', description: 'Keep enrolment and class records up to date.', items: groups.find(g => g.id === 'management').items.filter(m => ['students', 'parents', 'classes', 'promotion'].includes(m.id)) },
    { id: 'teaching', title: 'Teaching & assessment', description: 'Manage daily teaching, assessments and CBC records.', items: [...groups.find(g => g.id === 'daily').items, ...groups.find(g => g.id === 'management').items.filter(m => m.id === 'cat-management')] },
    { id: 'finance', title: 'Finance', description: 'Configure the school fee structure and collections.', items: groups.find(g => g.id === 'management').items.filter(m => m.id === 'fees') },
    { id: 'reports', title: 'Reports & performance', description: 'Review attendance and learner performance.', items: groups.find(g => g.id === 'reports').items },
    { id: 'administration', title: 'School administration', description: 'Manage staff and school operating dates.', items: [...groups.find(g => g.id === 'management').items.filter(m => m.id === 'teachers'), ...groups.find(g => g.id === 'settings').items] },
  ];

  return (
    <div style={{ backgroundColor: '#F3F4F7', minHeight: '100vh', paddingBottom: 88 }}>
      <div style={{ background: 'linear-gradient(125deg, #56336F 0%, #7B4F9B 65%, #9166AD 100%)', color: '#fff', padding: '22px 18px 30px' }}>
        <div style={{ maxWidth: 960, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 13, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 23 }}>🏫</div>
              <div>
                <div style={{ fontSize: 19, fontWeight: 750 }}>Headteacher Dashboard</div>
                <div style={{ fontSize: 12, opacity: 0.82, marginTop: 3 }}>Your school at a glance</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <InstallPrompt />
              <button onClick={handleLogout} style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', padding: '8px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Logout</button>
            </div>
          </div>
          <div style={{ marginTop: 25, fontSize: 13, opacity: 0.9 }}>Good morning. What would you like to work on?</div>
          <div style={{ marginTop: 5, fontSize: 12, opacity: 0.72 }}>Choose a task below to go directly to the relevant school record.</div>
        </div>
      </div>

      <YearEndBanner schoolId={schoolId} />

      <div style={{ maxWidth: 960, margin: '-12px auto 0', padding: '0 14px', position: 'relative' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: 12 }}>
          {quickActions.map(action => (
            <button key={action.route} onClick={() => navigate(action.route)} style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', padding: '17px 14px', border: '1px solid #E8E8ED', borderRadius: 14, background: '#fff', boxShadow: '0 4px 14px rgba(25,20,35,0.07)', cursor: 'pointer', minHeight: 88 }}>
              <span style={{ width: 43, height: 43, borderRadius: 12, background: action.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flexShrink: 0 }}>{action.icon}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#25232A' }}>{action.label}</span>
                <span style={{ display: 'block', fontSize: 11, lineHeight: 1.45, color: '#77717F', marginTop: 4 }}>{action.description}</span>
              </span>
              <span style={{ marginLeft: 'auto', color: '#A19AA9', fontSize: 19 }}>›</span>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 25, marginBottom: 13 }}>
          <div style={{ fontSize: 16, fontWeight: 750, color: '#292631' }}>School management</div>
          <div style={{ fontSize: 12, color: '#77717F', marginTop: 3 }}>All your school tools, organised by the work they support.</div>
        </div>

        <AccordionSections sections={headteacherSections} navigate={navigate} />
      </div>
    </div>
  );
}

function TeacherHome({ navigate, handleLogout }) {
  const dailyTasks = [
    { label: 'Record attendance', description: 'Mark today’s class register', icon: '📋', route: '/teacher/attendance', color: '#256D5A' },
    { label: 'Enter CAT scores', description: 'Record learner assessment results', icon: '📝', route: '/exams', color: '#B66A18' },
    { label: 'CBC competency ratings', description: 'Assess competencies and values', icon: '⭐', route: '/competency-ratings', color: '#6D4290' },
    { label: 'Prepare lesson plans', description: 'Plan and organise your lessons', icon: '📖', route: '/lesson-plans', color: '#2864A5' },
  ];

  const teacherSections = [
    {
      id: 'reports',
      title: 'Reports & learner performance',
      description: 'Review class results and attendance patterns.',
      items: groups.find(g => g.id === 'reports').items,
    },
    {
      id: 'support',
      title: 'Support',
      description: 'Get assistance with using the school system.',
      items: teacherExtraItems,
    },
  ];

  return (
    <div style={{ backgroundColor: '#F3F4F7', minHeight: '100vh', paddingBottom: 80 }}>
      <div style={{ background: 'linear-gradient(125deg, #56336F 0%, #7B4F9B 65%, #9166AD 100%)', color: '#fff', padding: '22px 18px 34px' }}>
        <div style={{ maxWidth: 960, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 13, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 23 }}>📚</div>
              <div>
                <div style={{ fontSize: 19, fontWeight: 750 }}>Teacher Dashboard</div>
                <div style={{ fontSize: 12, opacity: 0.82, marginTop: 3 }}>Your classroom workspace</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <InstallPrompt />
              <button onClick={handleLogout} style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', padding: '8px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Logout</button>
            </div>
          </div>
          <div style={{ marginTop: 25, fontSize: 21, fontWeight: 750 }}>Good morning!</div>
          <div style={{ marginTop: 5, fontSize: 12, opacity: 0.82 }}>Welcome back. What would you like to work on today?</div>
        </div>
      </div>

      <main style={{ maxWidth: 960, margin: '-13px auto 0', padding: '0 14px', position: 'relative' }}>
        <section>
          <div style={{ fontSize: 16, fontWeight: 750, color: '#292631', margin: '0 0 11px' }}>Daily classroom work</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: 12 }}>
            {dailyTasks.map(task => (
              <button key={task.route} onClick={() => navigate(task.route)} style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', padding: '17px 14px', border: '1px solid #E8E8ED', borderRadius: 14, background: '#fff', boxShadow: '0 4px 14px rgba(25,20,35,0.07)', cursor: 'pointer', minHeight: 88 }}>
                <span style={{ width: 43, height: 43, borderRadius: 12, background: task.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flexShrink: 0 }}>{task.icon}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#25232A' }}>{task.label}</span>
                  <span style={{ display: 'block', fontSize: 11, lineHeight: 1.45, color: '#77717F', marginTop: 4 }}>{task.description}</span>
                </span>
                <span style={{ marginLeft: 'auto', color: '#A19AA9', fontSize: 19 }}>›</span>
              </button>
            ))}
          </div>
        </section>

        <AccordionSections sections={teacherSections} navigate={navigate} />
      </main>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const teacherId = sessionStorage.getItem('teacher_id');
  const schoolId = sessionStorage.getItem('school_id');
  const role = sessionStorage.getItem('role') || 'teacher';

  useEffect(() => {
    if (!teacherId) navigate('/teacher/login', { replace: true });
  }, [teacherId, navigate]);

  function handleLogout() {
    sessionStorage.clear();
    navigate('/teacher/login', { replace: true });
  }

  const visibleGroups = groups
    .filter(g => g.roles.includes(role))
    .map(g => ({ ...g, items: g.items.filter(m => m.roles.includes(role)) }))
    .filter(g => g.items.length > 0);

  if (role === 'teacher') {
    const helpGroup = { id: 'extra', label: 'Support', items: teacherExtraItems.filter(m => m.roles.includes(role)) };
    if (helpGroup.items.length > 0 && !visibleGroups.some(g => g.items.find(m => m.id === 'help'))) visibleGroups.push(helpGroup);
  }

  return (
    <div>
      <PushManager teacherId={teacherId} />
      {role === 'head' ? (
        <>
          <HeadteacherHome navigate={navigate} schoolId={schoolId} handleLogout={handleLogout} />
        </>
      ) : (
        <TeacherHome navigate={navigate} handleLogout={handleLogout} />
      )}
    </div>
  );
}
