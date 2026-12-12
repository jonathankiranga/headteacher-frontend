import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLearningAreas, createLearningArea, updateLearningArea, deleteLearningArea, seedSchoolCurriculum } from '../utils/api.js';
import HelpPanel, { HelpSection, HelpStep, HelpTip } from '../components/HelpPanel.jsx';

export default function LearningAreasManagementPage() {
  const navigate = useNavigate();
  const schoolId = sessionStorage.getItem('school_id');
  const teacherId = sessionStorage.getItem('teacher_id');
  const [areas, setAreas] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState('ALL');
  const levels = ['PP1','PP2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7','Grade 8','Grade 9'];
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const seedingRef = useRef(false);
  const [editing, setEditing] = useState(null);
  const [areaName, setAreaName] = useState('');
  const [levelName, setLevelName] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function seedCurriculum() {
    if (seedingRef.current) return;
    if (selectedLevel === 'ALL') {
      setError('Select a specific grade before importing curriculum data.');
      return;
    }
    if (!window.confirm(`Import the existing CBC seed definitions for ${selectedLevel} into this school? Existing learning areas, strands and sub-strands will be kept; matching records will be skipped.`)) return;
    seedingRef.current = true;
    setSeeding(true);
    setError('');
    setNotice('');
    try {
      const result = await seedSchoolCurriculum(selectedLevel);
      setNotice(
        `${selectedLevel}: ${result.areas_added} learning areas, ${result.strands_added} strands and ${result.sub_strands_added} sub-strands added. ` +
        `${result.areas_skipped} existing learning areas and ${result.existing_records_skipped} existing strand/sub-strand records skipped.` +
        (result.areas_without_catalog ? ` ${result.areas_without_catalog} learning area(s) have no strand catalogue in the seed data.` : '')
      );
      await loadAreas();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not import the curriculum for this grade.');
    } finally {
      seedingRef.current = false;
      setSeeding(false);
    }
  }

  async function loadAreas() {
    if (!schoolId) return;
    setLoading(true);
    try {
      const results = await Promise.all(levels.map(level => getLearningAreas(schoolId, level)));
      const combined = results.flatMap((data, index) => (data.areas || []).map(area => ({ ...area, level_name: area.level_name || levels[index] })));
      const unique = new Map(combined.map(area => [String(area.area_id), area]));
      setAreas([...unique.values()].sort((a, b) => (a.level_name || '').localeCompare(b.level_name || '') || a.area_name.localeCompare(b.area_name)));
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load learning areas.');
    } finally { setLoading(false); }
  }

  useEffect(() => { loadAreas(); }, [schoolId]);

  const visibleAreas = selectedLevel === 'ALL'
    ? areas
    : areas.filter(area => (area.level_name || '').toLowerCase() === selectedLevel.toLowerCase());

  function resetForm() {
    setEditing(null);
    setAreaName('');
    setLevelName('');
    setError('');
  }

  async function saveArea(e) {
    e.preventDefault();
    if (!areaName.trim()) return setError('Enter a learning area name.');
    setSaving(true);
    setError('');
    try {
      const payload = { area_name: areaName.trim(), level_name: levelName || null, teacher_id: teacherId };
      if (editing) await updateLearningArea(editing.area_id, payload);
      else await createLearningArea({ ...payload, school_id: schoolId });
      setNotice(editing ? 'Learning area updated.' : 'Learning area added.');
      resetForm();
      await loadAreas();
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Could not save this learning area.');
    } finally { setSaving(false); }
  }

  async function removeArea(area) {
    if (!window.confirm(`Delete “${area.area_name}”? This is allowed only when no strands, sub-areas or assessment results depend on it. Existing assessment structures must not be disrupted.`)) return;
    setError('');
    setNotice('');
    try {
      await deleteLearningArea(area.area_id, teacherId);
      setNotice(`${area.area_name} deleted.`);
      await loadAreas();
    } catch (err) {
      const data = err.response?.data || {};
      setError(data.message || data.error || 'Could not delete this learning area.');
    }
  }

  return (
    <div style={{ backgroundColor: '#F8F8F8', minHeight: '100vh', paddingBottom: 70 }}>
      <div className="navbar px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button onClick={() => navigate('/school-head')} className="btn-ghost text-sm">← Staff</button>
          <h1 className="text-base font-bold" style={{ color: '#333' }}>Learning Areas</h1>
          <button onClick={() => setShowHelp(true)} className="btn-ghost text-sm">❓ Help</button>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-5">
        <div className="rounded-lg border p-4" style={{ backgroundColor: '#FFF8E1', borderColor: '#FFE082' }}>
          <p className="text-sm font-semibold" style={{ color: '#795548' }}>Please take care when changing learning areas</p>
          <p className="text-xs mt-1" style={{ color: '#795548' }}>Learning areas may be connected to strands, sub-strands, assessments and learner results. Renaming affects the area label. Deletion is blocked by the system when dependent records exist. Do not delete an area merely because it is not currently taught.</p>
        </div>

        <form onSubmit={saveArea} className="card p-5 space-y-3">
          <h2 className="font-semibold text-sm" style={{ color: '#333' }}>{editing ? 'Edit learning area' : 'Add a learning area'}</h2>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>Learning area name</label>
            <input value={areaName} onChange={e => setAreaName(e.target.value)} className="input-field" placeholder="e.g. Mathematics" required />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: '#555' }}>Grade level (optional)</label>
            <select value={levelName} onChange={e => setLevelName(e.target.value)} className="input-field">
              <option value="">All / not specified</option>
              {['PP1','PP2','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7','Grade 8','Grade 9'].map(level => <option key={level} value={level}>{level}</option>)}
            </select>
          </div>
          {error && <p className="text-sm" style={{ color: '#C62828' }}>{error}</p>}
          {notice && <p className="text-sm" style={{ color: '#2E7D32' }}>{notice}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-secondary text-sm">{saving ? 'Saving…' : editing ? 'Save changes' : 'Add learning area'}</button>
            {editing && <button type="button" onClick={resetForm} className="btn-ghost text-sm">Cancel edit</button>}
          </div>
        </form>

        <div className="card p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <h2 className="font-semibold text-sm" style={{ color: '#333' }}>School learning areas</h2>
              <p className="text-xs mt-1" style={{ color: '#888' }}>Filter the table by grade to avoid mixing learning areas from different grades.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="learning-area-grade-filter" className="text-xs font-medium" style={{ color: '#555' }}>Grade</label>
              <select id="learning-area-grade-filter" value={selectedLevel} onChange={e => setSelectedLevel(e.target.value)} className="input-field text-sm" style={{ minWidth: 150 }}>
                <option value="ALL">All Grades</option>
                {levels.map(level => <option key={level} value={level}>{level}</option>)}
              </select>
              <button type="button" onClick={seedCurriculum} disabled={seeding || selectedLevel === 'ALL'} className="btn-secondary text-sm">
                {seeding ? 'Importing…' : 'Import CBC Curriculum'}
              </button>
            </div>
          </div>
          {loading ? <p className="text-sm" style={{ color: '#888' }}>Loading…</p> :
            visibleAreas.length === 0 ? <p className="text-sm" style={{ color: '#888' }}>No learning areas found for {selectedLevel === 'ALL' ? 'this school' : selectedLevel}.</p> :
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr style={{ backgroundColor: '#FAFAFA', borderBottom: '1px solid #E0E0E0' }}>
                    <th className="px-3 py-2 text-xs font-semibold" style={{ color: '#777' }}>Learning Area</th>
                    <th className="px-3 py-2 text-xs font-semibold" style={{ color: '#777' }}>Grade</th>
                    <th className="px-3 py-2 text-xs font-semibold text-right" style={{ color: '#777' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAreas.map((area, index) => (
                    <tr key={area.area_id} style={{ borderBottom: index < visibleAreas.length - 1 ? '1px solid #F0F0F0' : 'none' }}>
                      <td className="px-3 py-3 text-sm font-medium" style={{ color: '#333' }}>{area.area_name}</td>
                      <td className="px-3 py-3 text-xs" style={{ color: '#888' }}>{area.level_name || 'All / not specified'}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => { setEditing(area); setAreaName(area.area_name); setLevelName(area.level_name || ''); setError(''); setNotice(''); }} className="text-xs px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'rgba(123,79,155,0.08)', color: '#7B4F9B' }}>Edit</button>
                          <button onClick={() => removeArea(area)} className="text-xs px-3 py-1.5 rounded-lg" style={{ backgroundColor: '#FFEBEE', color: '#C62828' }}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
        </div>
      </div>
      <HelpPanel open={showHelp} onClose={() => setShowHelp(false)} title="Learning Areas — Help">
        <HelpSection icon="📘" title="What are learning areas?">These are the subjects or curriculum areas used to organise strands, sub-strands, assessments and learner progress.</HelpSection>
        <HelpSection icon="➕" title="Adding or editing">
          <HelpStep n={1}>Enter the official learning area name.</HelpStep>
          <HelpStep n={2}>Choose a grade if the area applies only to a particular grade. Leave it blank when it applies across grades.</HelpStep>
          <HelpStep n={3}>Save. Check the spelling and grade before creating assessments against the area.</HelpStep>
        </HelpSection>
        <HelpSection icon="⚠️" title="Deleting">Deletion is intended only for an unused learning area. The server checks for dependent sub-areas, strands, exam results and assessment results. If any exist, deletion is rejected and the message explains the dependencies.</HelpSection>
        <HelpTip>When unsure, edit the name or leave the area in place. Do not delete an area that has already been used for learner assessment.</HelpTip>
      </HelpPanel>
    </div>
  );
}
