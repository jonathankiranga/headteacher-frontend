import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getClasses, seedSchoolCurriculum } from '../utils/api.js';
import { getLearningAreas, getExamSessions, getLearningAreasWithSubAreas, getExamSessionStudents, getExamSessionResults, saveExamResults } from '../utils/api.js';
import { saveExamResultsOffline, getUnsyncedExamResults, markExamResultsSynced } from '../utils/indexedDB.js';
import HelpPanel, { HelpSection, HelpStep, HelpTip } from '../components/HelpPanel.jsx';

export default function ExamsPage() {
  const navigate = useNavigate();
  const teacherId = sessionStorage.getItem('teacher_id');
  const schoolId = sessionStorage.getItem('school_id');
  const role = sessionStorage.getItem('role');

  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [term, setTerm] = useState('Term 1');
  const [year, setYear] = useState(new Date().getFullYear());
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState('');
  const [session, setSession] = useState(null);
  const [students, setStudents] = useState([]);
  const [areas, setAreas] = useState([]);
  const [results, setResults] = useState({});
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [msg, setMsg] = useState('');
  const [premiumBlocked, setPremiumBlocked] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const syncingRef = useRef(false);

  // ─── Background Sync ──────────────────────────────────────────
  const syncPendingExamResults = useCallback(async () => {
    if (!navigator.onLine) return;
    if (syncingRef.current) return; // prevent concurrent syncs
    const pending = await getUnsyncedExamResults();
    if (pending.length === 0) return;

    syncingRef.current = true;
    setSyncStatus(`Syncing ${pending.length} offline result(s)...`);

    // Group by session_id
    const bySession = {};
    pending.forEach(r => {
      if (!bySession[r.session_id]) bySession[r.session_id] = [];
      bySession[r.session_id].push(r);
    });

    const syncedIds = [];
    let failCount = 0;
    for (const [sid, results] of Object.entries(bySession)) {
      try {
        await saveExamResults(sid, results, teacherId);
        results.forEach(r => { if (r.id != null) syncedIds.push(r.id); });
      } catch (e) {
        failCount++;
        console.error('[SYNC] Failed to sync session', sid, e.message);
      }
    }

    if (syncedIds.length > 0) await markExamResultsSynced(syncedIds);

    syncingRef.current = false;
    if (failCount === 0) {
      setSyncStatus(`✓ Synced ${syncedIds.length} result(s)`);
    } else {
      setSyncStatus(`Synced ${syncedIds.length}, failed ${failCount} session(s) — will retry`);
    }
    setTimeout(() => setSyncStatus(''), 4000);
  }, [teacherId]);

  // Run sync on mount, every 5 minutes, and when connectivity returns
  useEffect(() => {
    syncPendingExamResults();
    const timer = setInterval(syncPendingExamResults, 5 * 60 * 1000);
    window.addEventListener('online', syncPendingExamResults);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', syncPendingExamResults);
    };
  }, [syncPendingExamResults]);

  useEffect(() => {
    if (!schoolId) return;
    api.get('/api/exam-sessions/premium-status', { params: { school_id: schoolId } })
      .then(r => setPremiumBlocked(r.data.blocked || false))
      .catch(() => {});
  }, [schoolId]);

  const isClosed = session?.status === 'Closed';
  const isReadOnly = isClosed || role !== 'head' && role !== 'teacher';

  // Load classes
  useEffect(() => {
    if (!teacherId) { navigate('/teacher/login', { replace: true }); return; }
    // Load all classes for this school
    if (schoolId) {
      getClasses(schoolId).then(d => {
        setClasses((d.classes || []).map(c => ({ value: c.class_id, label: c.class_name })));
      }).catch(() => {});
    }
  }, [teacherId, schoolId, navigate]);

  // Load sessions when class/term/year changes
  useEffect(() => {
    if (!schoolId || !classId) { setSessions([]); return; }
    getExamSessions({ school_id: schoolId, class_id: classId, term, year })
      .then(d => setSessions(d.sessions || []))
      .catch(() => {});
  }, [schoolId, classId, term, year]);

  // Load the KICD strand tree (Learning Area → Strand → Sub-strand)
  useEffect(() => {
    if (!schoolId || !classId) { setAreas([]); return; }
    getLearningAreasWithSubAreas(schoolId, classId, term).then(d => {
      console.log('[DEBUG ExamsPage] strand-tree areas:', d.areas?.length);
      const areasList = (d.areas || [])
        .map(a => ({
          area_id: a.area_id,
          area_name: a.area_name,
          strands: (a.strands || []).filter(s => (s.sub_strands || []).length > 0),
        }))
        .filter(a => a.strands.length > 0);
      setAreas(areasList.sort((a, b) => a.area_name?.localeCompare(b.area_name)));
    }).catch(err => {
      console.error('[DEBUG ExamsPage] Error:', err);
    });
  }, [schoolId, classId, term]);

  // Load the exact roster belonging to the selected CAT session.
  useEffect(() => {
    if (!sessionId) { setStudents([]); return; }
    let cancelled = false;
    getExamSessionStudents(sessionId)
      .then(data => { if (!cancelled) setStudents(data.students || []); })
      .catch(err => {
        if (!cancelled) {
          setStudents([]);
          setMsg(err?.response?.data?.error || 'Could not load students for this CAT session.');
        }
      });
    return () => { cancelled = true; };
  }, [sessionId]);

  // Load existing results when session changes
  useEffect(() => {
    if (!sessionId) { setResults({}); setSession(null); return; }
    const s = sessions.find(x => x.session_id === parseInt(sessionId));
    setSession(s || null);
    getExamSessionResults(sessionId).then(d => {
      const map = {};
      (d.results || []).forEach(r => {
        if (!map[r.student_id]) map[r.student_id] = {};
        map[r.student_id][r.sub_strand_id] = { score: r.score, out_of: r.out_of, level: r.performance_level };
      });
      setResults(map);
    }).catch(() => {});
  }, [sessionId, sessions]);

  async function handleImportCurriculum() {
    const selectedClass = classes.find(c => String(c.value) === String(classId));
    if (!selectedClass) {
      setMsg('Select a class before importing its CBC curriculum.');
      return;
    }
    if (seeding) return;
    const levelName = selectedClass.label;
    if (!window.confirm(`Import the CBC learning areas, strands and sub-strands for ${levelName} into this school? Existing curriculum records will be skipped.`)) return;

    setSeeding(true);
    setMsg('');
    try {
      const seeded = await seedSchoolCurriculum(levelName);
      const tree = await getLearningAreasWithSubAreas(schoolId, classId, term);
      const areasList = (tree.areas || [])
        .map(a => ({
          area_id: a.area_id,
          area_name: a.area_name,
          strands: (a.strands || []).filter(s => (s.sub_strands || []).length > 0),
        }))
        .filter(a => a.strands.length > 0);
      setAreas(areasList.sort((a, b) => a.area_name?.localeCompare(b.area_name)));
      setMsg(`Curriculum imported for ${levelName}. Added: ${seeded.areas_added || 0} learning areas, ${seeded.strands_added || 0} strands and ${seeded.sub_strands_added || 0} sub-strands. Existing records were skipped.`);
    } catch (err) {
      setMsg(err?.response?.data?.error || err?.response?.data?.message || 'CBC curriculum import failed.');
    } finally {
      setSeeding(false);
    }
  }

  const updateScore = useCallback((studentId, subStrandId, field, value) => {
    setResults(prev => {
      const next = { ...prev };
      if (!next[studentId]) next[studentId] = {};
      next[studentId] = { ...next[studentId] };
      next[studentId][subStrandId] = { ...next[studentId][subStrandId], [field]: value === '' ? '' : Number(value) };
      return next;
    });
  }, []);

  const getStudentArea = (studentId, area) => {
    let totalScore = 0, totalOutOf = 0;
    const subResults = (area.strands || []).flatMap(st => (st.sub_strands || []).map(ss => {
      const r = results[studentId]?.[ss.sub_strand_id] || {};
      const score = parseFloat(r.score);
      const outOf = parseFloat(r.out_of);
      const valid = !isNaN(score) && !isNaN(outOf) && outOf > 0;
      if (valid) { totalScore += score; totalOutOf += outOf; }
      return { ...ss, strand_name: st.strand_name, score: r.score ?? '', outOf: r.out_of ?? '', valid };
    }));
    const pct = totalOutOf > 0 ? Math.round(totalScore / totalOutOf * 1000) / 10 : null;
    let level = null;
    if (pct !== null) {
      if (pct >= 80) level = 'EE';
      else if (pct >= 60) level = 'ME';
      else if (pct >= 40) level = 'AE';
      else level = 'BE';
    }
    return { subResults, totalScore, totalOutOf, pct, level };
  };

  async function handleSave() {
    setSaving(true);
    setMsg('');
    const payload = [];
    for (const studentId of Object.keys(results)) {
      for (const [subStrandId, r] of Object.entries(results[studentId])) {
        const score = parseFloat(r.score);
        const outOf = parseFloat(r.out_of);
        if (!isNaN(score) && !isNaN(outOf)) {
          payload.push({ student_id: studentId, sub_strand_id: parseInt(subStrandId), score, out_of: outOf });
        }
      }
    }
    if (payload.length === 0) { setMsg('No scores to save'); setSaving(false); return; }
    try {
      await saveExamResultsOffline(sessionId, payload);
      if (navigator.onLine) {
        await saveExamResults(sessionId, payload, teacherId);
        setMsg(`Saved ${payload.length} scores`);
      } else {
        setMsg(`Saved ${payload.length} scores offline — will sync when online`);
      }
    } catch (e) {
      const errData = e?.response?.data;
      if (errData?.error === 'EXAM_POSTING_BLOCKED') {
        setMsg('⚠️ ' + errData.message);
      } else {
        setMsg('Save failed: ' + (errData?.message || e.message));
      }
    }
    setSaving(false);
  }

  const filteredStudents = students.filter(s => !classId || String(s.class_id) === String(classId));

  return (
    <div style={{ backgroundColor: '#F8F8F8', minHeight: '100vh', paddingBottom: 70 }}>
      <div className="navbar px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button onClick={() => navigate('/home')} className="btn-ghost text-sm">← Back</button>
          <h1 className="text-base font-bold" style={{ color: '#333' }}>CAT Exams</h1>
          <div className="flex items-center gap-2">
            <div className="text-xs" style={{ color: syncStatus.startsWith('✓') ? '#2E7D32' : '#888' }}>
              {syncStatus || (!navigator.onLine ? '● Offline' : '')}
            </div>
            <button onClick={() => setShowHelp(true)} className="btn-ghost text-sm" aria-label="Help">❓</button>
          </div>
        </div>
      </div>

      {premiumBlocked && (
        <div className="max-w-3xl mx-auto px-4 pt-4">
          <div className="p-3 rounded-lg text-sm" style={{ backgroundColor: '#FFEBEE', border: '1px solid #EF9A9A', color: '#C62828' }}>
            <strong>⚠️ Premium Payment Required:</strong> The school has not paid the premium for this term. Exam results cannot be posted until payment is completed.
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
        {/* Row 1: Selectors */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>Class</label>
            <select value={classId} onChange={e => setClassId(e.target.value)} className="input-field text-sm">
              <option value="">Select class</option>
              {classes.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>Term</label>
            <select value={term} onChange={e => setTerm(e.target.value)} className="input-field text-sm">
              <option>Term 1</option><option>Term 2</option><option>Term 3</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>Year</label>
            <select value={year} onChange={e => setYear(parseInt(e.target.value))} className="input-field text-sm">
              {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>CAT Session</label>
            <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="input-field text-sm">
              <option value="">Select session</option>
              {sessions.map(s => (
                <option key={s.session_id} value={s.session_id}>
                  {s.exam_type} — {s.exam_name} ({s.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Manage/Create link for headteacher */}
        {role === 'head' && (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              onClick={handleImportCurriculum}
              disabled={!classId || seeding}
              className="btn-primary !w-auto px-4 !py-2 !text-xs disabled:opacity-50"
              title={!classId ? 'Select a class first' : 'Import learning areas, strands and sub-strands for the selected class'}
            >
              {seeding ? 'Importing CBC Curriculum...' : 'Import CBC Curriculum'}
            </button>
            <button onClick={() => navigate('/cat-management')} className="text-xs font-medium" style={{ color: '#1a1a6c' }}>
              + Manage CAT Sessions
            </button>
          </div>
        )}

        {/* Session info */}
        {session && (
          <div className="card p-3 flex items-center justify-between">
            <div>
              <span className="font-bold text-sm">{session.exam_type}: {session.exam_name}</span>
              <span className="text-xs ml-2" style={{ color: '#888' }}>
                {session.open_date ? `Open: ${session.open_date}` : ''}
                {session.close_date ? ` — Close: ${session.close_date}` : ''}
              </span>
            </div>
            <span className={`text-xs font-bold px-2 py-1 rounded ${
              session.status === 'Open' ? 'bg-green-100 text-green-700' :
              session.status === 'Closed' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
            }`}>
              {session.status}
            </span>
          </div>
        )}

        {/* No session message */}
        {classId && sessions.length === 0 && (
          <div className="card p-4 text-center text-sm" style={{ color: '#888' }}>
            {role === 'head'
              ? 'No CAT sessions for this class. Create one in Manage CAT Sessions.'
              : 'No CAT sessions available. Ask your headteacher to create one.'}
          </div>
        )}

        {sessionId && classId && areas.length === 0 && (
          <div className="card p-4">
            <h3 className="font-bold text-sm mb-2">Students in this CAT session ({filteredStudents.length})</h3>
            {filteredStudents.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr><th className="text-left py-2 px-2">#</th><th className="text-left py-2 px-2">Student</th></tr></thead>
                  <tbody>
                    {filteredStudents.map((student, index) => (
                      <tr key={student.student_id} className="border-t">
                        <td className="py-2 px-2">{index + 1}</td>
                        <td className="py-2 px-2">{student.full_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm" style={{ color: '#888' }}>No students are registered in this class.</p>}
            <p className="text-xs mt-2" style={{ color: '#888' }}>No learning-area sub-strands are configured for this class and term, so score-entry columns cannot be displayed yet.</p>
          </div>
        )}

        {/* Score entry grid by learning area — Strand → Sub-strand columns */}
        {sessionId && classId && areas.map(area => {
          const colCount = (area.strands || []).reduce((n, st) => n + (st.sub_strands || []).length, 0);
          if (colCount === 0) return null;
          return (
            <div key={area.area_id} className="card overflow-hidden">
              <h3 className="px-4 py-2 font-bold text-sm" style={{ backgroundColor: '#F0F0FF', color: '#1a1a6c', borderBottom: '1px solid #E0E0E0' }}>
                {area.area_name}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full" style={{ minWidth: colCount * 110 + 160 }}>
                  <thead>
                    <tr style={{ backgroundColor: '#FAFAFA' }}>
                      <th className="text-left px-2 py-2 text-xs font-semibold uppercase sticky left-0 bg-gray-50 z-10" style={{ color: '#888', borderBottom: '1px solid #E0E0E0', minWidth: 120 }} rowSpan={2}>Student</th>
                      {(area.strands || []).map(st => (
                        <th key={st.strand_id} colSpan={st.sub_strands?.length || 1}
                            className="text-center px-1 py-2 text-xs font-semibold"
                            style={{ color: '#7B4F9B', backgroundColor: '#F7F0FB', borderBottom: '1px solid #E0E0E0', minWidth: 110 }}>
                          {st.strand_name}
                        </th>
                      ))}
                      <th className="text-center px-2 py-2 text-xs font-semibold uppercase" style={{ color: '#888', borderBottom: '1px solid #E0E0E0', minWidth: 90 }} rowSpan={2}>
                        Total<br /><span style={{ fontSize: 9, fontWeight: 400 }}>Score / Level</span>
                      </th>
                    </tr>
                    <tr style={{ backgroundColor: '#FAFAFA' }}>
                      {(area.strands || []).flatMap(st => (st.sub_strands || []).map(ss => (
                        <th key={ss.sub_strand_id} className="text-center px-1 py-2 text-xs font-semibold uppercase" style={{ color: '#888', borderBottom: '1px solid #E0E0E0', minWidth: 110 }}>
                          {ss.sub_strand_name}<br /><span style={{ fontSize: 9, fontWeight: 400 }}>Score / Out of</span>
                        </th>
                      )))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((s, si) => {
                      const { subResults, totalScore, totalOutOf, pct, level } = getStudentArea(s.student_id, area);
                      return (
                        <tr key={s.student_id} style={{ borderBottom: si < filteredStudents.length - 1 ? '1px solid #F0F0F0' : 'none' }}>
                          <td className="px-2 py-2 text-sm sticky left-0 bg-white" style={{ color: '#333', fontWeight: 500 }}>{s.full_name}</td>
                          {subResults.map(sr => (
                            <td key={sr.sub_strand_id} className="px-1 py-2 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-0.5">
                                <input type="number" min="0" step="0.5"
                                  value={sr.score === '' ? '' : sr.score}
                                  disabled={isClosed}
                                  onChange={e => updateScore(s.student_id, sr.sub_strand_id, 'score', e.target.value)}
                                  className="w-14 text-center py-1 rounded border text-xs"
                                  style={{ borderColor: '#E0E0E0' }}
                                />
                                <span className="text-xs" style={{ color: '#999' }}>/</span>
                                <input type="number" min="0" step="0.5"
                                  value={sr.outOf === '' ? '' : sr.outOf}
                                  disabled={isClosed}
                                  onChange={e => updateScore(s.student_id, sr.sub_strand_id, 'out_of', e.target.value)}
                                  className="w-14 text-center py-1 rounded border text-xs"
                                  style={{ borderColor: '#E0E0E0' }}
                                />
                              </div>
                            </td>
                          ))}
                          <td className="px-2 py-2 text-center font-bold text-sm">
                            {totalOutOf > 0 ? (
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#333' }}>
                                  {totalScore}/{totalOutOf}
                                </div>
                                {level && (
                                  <span style={{
                                    display: 'inline-block', marginTop: 2,
                                    padding: '1px 7px', borderRadius: 5, fontSize: 11, fontWeight: 700,
                                    backgroundColor: level === 'EE' ? '#E8F5E9' : level === 'ME' ? '#E3F2FD' : level === 'AE' ? '#FFF3E0' : '#FFEBEE',
                                    color: level === 'EE' ? '#2E7D32' : level === 'ME' ? '#1565C0' : level === 'AE' ? '#E65100' : '#C62828',
                                  }}>{level}</span>
                                )}
                              </div>
                            ) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!isClosed && (
                <div className="p-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs" style={{ color: '#888' }}>{filteredStudents.length} students</span>
                  <button onClick={handleSave} disabled={saving} className="btn-primary !w-auto px-6 !py-2 !text-sm">
                    {saving ? 'Saving...' : 'Save All'}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {msg && (
          <div className="text-sm text-center py-2 rounded-lg" style={{
            backgroundColor: msg.includes('Failed') || msg.includes('failed') ? '#FFEBEE' : '#E8F5E9',
            color: msg.includes('Failed') || msg.includes('failed') ? '#C62828' : '#2E7D32'
          }}>{msg}</div>
        )}
      </div>

      <HelpPanel open={showHelp} onClose={() => setShowHelp(false)} title="CAT Exams — Help">
        <HelpSection icon="📝" title="What is this screen?">
          This is where teachers enter Continuous Assessment Test (CAT) scores for their
          students. Following the KICD curriculum, each <strong>Learning Area</strong> is
          broken into <strong>Strands</strong>, and each strand into
          <strong> Sub-strands</strong> — scores are recorded per sub-strand.
        </HelpSection>
        <HelpSection icon="👣" title="How to enter scores">
          <HelpStep n={1}>Select the <strong>Class</strong>, <strong>Term</strong>, and <strong>Year</strong>.</HelpStep>
          <HelpStep n={2}>Pick a <strong>CAT Session</strong> from the dropdown. Sessions are created by the headteacher in <em>CAT Sessions Manager</em>.</HelpStep>
          <HelpStep n={3}>For each student, enter a <strong>Score</strong> and an <strong>Out of</strong> value for every sub-strand column. The system calculates the percentage and assigns an EE/ME/AE/BE level automatically.</HelpStep>
          <HelpStep n={4}>Tap <strong>Save All</strong> at the bottom of each learning area table. The app saves offline and syncs when connected.</HelpStep>
        </HelpSection>
        <HelpSection icon="🏆" title="Performance levels">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
            {[['EE','80%+','#E8F5E9','#2E7D32'],['ME','60–79%','#E3F2FD','#1565C0'],['AE','40–59%','#FFF3E0','#E65100'],['BE','<40%','#FFEBEE','#C62828']].map(([l,r,bg,c]) => (
              <div key={l} style={{ padding:'6px 10px', borderRadius:6, backgroundColor:bg }}>
                <strong style={{ color:c }}>{l}</strong>
                <div style={{ fontSize:11, color:'#555' }}>{r}</div>
              </div>
            ))}
          </div>
        </HelpSection>
        <HelpSection icon="🔒" title="Closed sessions">
          Once the headteacher closes a session, scores become read-only. Re-open the
          session in <em>CAT Sessions Manager</em> if corrections are needed.
        </HelpSection>
        <HelpSection icon="👨‍👩‍👧" title="How it affects parents">
          Premium-subscribed parents receive a WhatsApp summary of their child's CAT
          results when scores are saved to a closed session.
        </HelpSection>
        <HelpTip>Works offline — scores are stored locally and uploaded automatically when the internet is restored. Watch the sync indicator in the top bar.</HelpTip>
      </HelpPanel>
    </div>
  );
}
