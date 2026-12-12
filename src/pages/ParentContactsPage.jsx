import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api.js';

export default function ParentContactsPage() {
  const navigate = useNavigate();
  const schoolId = sessionStorage.getItem('school_id');
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedParentIds, setSelectedParentIds] = useState([]);
  const [bulkSending, setBulkSending] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [editing, setEditing] = useState(null);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [managing, setManaging] = useState(null);
  const [relationshipRows, setRelationshipRows] = useState([]);
  const [schoolStudents, setSchoolStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [relationshipType, setRelationshipType] = useState('Parent/Guardian');
  const [isPrimary, setIsPrimary] = useState(false);
  const [canViewResults, setCanViewResults] = useState(true);
  const [canViewFees, setCanViewFees] = useState(true);
  const [relationshipBusy, setRelationshipBusy] = useState(false);
  const [relationshipError, setRelationshipError] = useState('');
  const [showAddParent, setShowAddParent] = useState(false);
  const [schoolStudentsForAdd, setSchoolStudentsForAdd] = useState([]);
  const [newParent, setNewParent] = useState({ full_name: '', phone: '', email: '', student_id: '', relationship_type: 'Parent/Guardian' });
  const [addingParent, setAddingParent] = useState(false);
  const [addParentError, setAddParentError] = useState('');


  async function loadParents() {
    if (!schoolId) {
      setError('No school is selected. Sign in again and select your school.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/api/school-head/${encodeURIComponent(schoolId)}/parents`);
      setParents(data.parents || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load parent contacts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadParents(); }, [schoolId]);
  useEffect(() => {
    if (!schoolId) return;
    api.get(`/api/school-head/${encodeURIComponent(schoolId)}/students`)
      .then(({ data }) => setSchoolStudentsForAdd(data.students || []))
      .catch(() => {});
  }, [schoolId]);

  function openAddParent() {
    setNewParent({ full_name: '', phone: '', email: '', student_id: '', relationship_type: 'Parent/Guardian' });
    setAddParentError('');
    setShowAddParent(true);
  }

  async function createParent(e) {
    e.preventDefault();
    setAddingParent(true);
    setAddParentError('');
    try {
      const { data } = await api.post(`/api/school-head/${encodeURIComponent(schoolId)}/parents`, newParent);
      setNotice(data.created_or_reused
        ? 'Parent account created or matched and linked as the student’s primary parent.'
        : 'Parent account saved.');
      setShowAddParent(false);
      await loadParents();
    } catch (err) {
      setAddParentError(err.response?.data?.error || 'Unable to create or link the parent.');
    } finally { setAddingParent(false); }
  }


  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parents;
    return parents.filter(p =>
      [p.parent_name, p.phone, p.email, p.student_names].some(v => String(v || '').toLowerCase().includes(q))
    );
  }, [parents, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageParents = filtered.slice((page - 1) * pageSize, page * pageSize);
  const selectedParents = parents.filter(parent => selectedParentIds.includes(String(parent.parent_account_id)));
  const selectablePageIds = pageParents.map(parent => String(parent.parent_account_id));
  const allPageSelected = selectablePageIds.length > 0 && selectablePageIds.every(id => selectedParentIds.includes(id));

  useEffect(() => { setPage(1); }, [search]);

  function toggleParentSelection(parentId) {
    const id = String(parentId);
    setSelectedParentIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }

  function togglePageSelection() {
    setSelectedParentIds(current => allPageSelected
      ? current.filter(id => !selectablePageIds.includes(id))
      : [...new Set([...current, ...selectablePageIds])]);
  }

  function clearSelection() { setSelectedParentIds([]); }

  function exportSelectedParents() {
    if (!selectedParents.length) return;
    const columns = ['Parent Name', 'Phone', 'Email', 'Linked Students'];
    const rows = selectedParents.map(parent => [
      parent.parent_name || '',
      parent.phone || '',
      parent.email || '',
      parent.student_names || ''
    ]);
    const csv = [columns, ...rows].map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\\r\\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'selected-parent-contacts.csv';
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${selectedParents.length} selected parent contact(s).`);
  }

  async function sendSelectedPortalLinks() {
    if (!selectedParents.length || bulkSending) return;
    const eligible = selectedParents.filter(parent => parent.email && Number(parent.student_count || 0) > 0);
    const skipped = selectedParents.length - eligible.length;
    if (!eligible.length) {
      setError('None of the selected parents has both an email address and linked students.');
      return;
    }
    if (!window.confirm(`Send Parent Portal links to ${eligible.length} selected parent(s)?${skipped ? ` ${skipped} selected record(s) will be skipped because email or linked students are missing.` : ''}`)) return;
    setBulkSending(true);
    setError('');
    setNotice('');
    let sent = 0;
    const failures = [];
    for (const parent of eligible) {
      try {
        await api.post(`/api/school-head/${encodeURIComponent(schoolId)}/parents/${parent.parent_account_id}/send-portal-link`);
        sent += 1;
      } catch (err) {
        failures.push(parent.parent_name || parent.phone || String(parent.parent_account_id));
      }
    }
    setBulkSending(false);
    setNotice(`Parent Portal links sent: ${sent}. Skipped: ${skipped}. Failed: ${failures.length}.${failures.length ? ' Failed records: ' + failures.join(', ') : ''}`);
    if (!failures.length) clearSelection();
  }

  function openEditor(parent) {
    setEditing(parent);
    setEmail(parent.email || '');
    setError('');
    setFormError('');
    setNotice('');
  }

  async function saveEmail(e) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    setFormError('');
    setNotice('');
    try {
      const { data } = await api.put(
        `/api/school-head/${encodeURIComponent(schoolId)}/parents/${editing.parent_account_id}/contact`,
        { email: email.trim() }
      );
      setNotice(data.message || 'Parent email updated.');
      setEditing(null);
      await loadParents();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Unable to save parent email.');
    } finally {
      setSaving(false);
    }
  }

  async function sendPortalLink(parent) {
    if (!parent.email) {
      setError('Add the parent email address before sending the portal link.');
      return;
    }
    if (!window.confirm(`Send the Parent Portal link to ${parent.email}?`)) return;
    setSendingId(parent.parent_account_id);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post(
        `/api/school-head/${encodeURIComponent(schoolId)}/parents/${parent.parent_account_id}/send-portal-link`
      );
      setNotice(`Parent Portal link sent to ${data.recipient}.`);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to send the Parent Portal link.');
    } finally {
      setSendingId(null);
    }
  }

  async function openStudentManager(parent) {
    setManaging(parent);
    setRelationshipError('');
    setRelationshipRows([]);
    setSchoolStudents([]);
    setStudentSearch('');
    setSelectedStudentId('');
    setRelationshipType('Parent/Guardian');
    setIsPrimary(false);
    setCanViewResults(true);
    setCanViewFees(true);
    setRelationshipBusy(true);
    try {
      const [relationshipResponse, studentResponse] = await Promise.all([
        api.get(`/api/school-head/${encodeURIComponent(schoolId)}/parents/${parent.parent_account_id}/students`),
        api.get(`/api/school-head/${encodeURIComponent(schoolId)}/students`)
      ]);
      setRelationshipRows(relationshipResponse.data.students || []);
      setSchoolStudents(studentResponse.data.students || []);
    } catch (err) {
      setRelationshipError(err.response?.data?.error || 'Unable to load student relationships.');
    } finally { setRelationshipBusy(false); }
  }

  async function linkStudent(e) {
    e.preventDefault();
    if (!managing || !selectedStudentId) return;
    setRelationshipBusy(true);
    setRelationshipError('');
    try {
      await api.post(`/api/school-head/${encodeURIComponent(schoolId)}/parents/${managing.parent_account_id}/students`,
        { student_id: selectedStudentId, relationship_type: relationshipType, is_primary: isPrimary,
          can_view_results: canViewResults, can_view_fees: canViewFees });
      await openStudentManager(managing);
      await loadParents();
    } catch (err) {
      setRelationshipError(err.response?.data?.error || 'Unable to link this student.');
    } finally { setRelationshipBusy(false); }
  }

  async function deactivateRelationship(student) {
    if (!managing || !window.confirm(`Deactivate ${student.student_name} from this parent account? Parent Portal access to this student will be removed.`)) return;
    setRelationshipBusy(true);
    setRelationshipError('');
    try {
      await api.delete(`/api/school-head/${encodeURIComponent(schoolId)}/parents/${managing.parent_account_id}/students/${encodeURIComponent(student.student_id)}`);
      await openStudentManager(managing);
      await loadParents();
    } catch (err) {
      setRelationshipError(err.response?.data?.error || 'Unable to deactivate this relationship.');
    } finally { setRelationshipBusy(false); }
  }

  async function activateRelationship(student) {
    if (!managing || !window.confirm(`Restore ${student.student_name} as a linked learner for this parent? Parent Portal access will be restored subject to the student's enrollment status.`)) return;
    setRelationshipBusy(true);
    setRelationshipError('');
    try {
      await api.post(`/api/school-head/${encodeURIComponent(schoolId)}/parents/${managing.parent_account_id}/students`,
        { student_id: student.student_id, relationship_type: student.relationship_type || 'Parent/Guardian',
          is_primary: false, can_view_results: Boolean(Number(student.can_view_results)),
          can_view_fees: Boolean(Number(student.can_view_fees)) });
      await openStudentManager(managing);
      await loadParents();
    } catch (err) {
      setRelationshipError(err.response?.data?.error || 'Unable to reactivate this relationship.');
    } finally { setRelationshipBusy(false); }
  }

  const activeStudentIds = new Set(relationshipRows.filter(r => r.status === 'active').map(r => String(r.student_id)));
  const availableStudents = schoolStudents.filter(student =>
    !activeStudentIds.has(String(student.student_id)) &&
    [student.full_name, student.student_id, student.admission_number, student.class_name]
      .some(value => String(value || '').toLowerCase().includes(studentSearch.trim().toLowerCase()))
  );

  return (
    <div style={{ background: '#F8F8F8', minHeight: '100vh', paddingBottom: 90 }}>
      <div style={{ background: '#fff', borderBottom: '1px solid #EAE7ED', position: 'sticky', top: 0, zIndex: 20 }}>
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '15px 16px' }}>
          <button onClick={() => navigate('/home')} style={{ border: 0, background: 'none', color: '#7B4F9B', padding: 0, marginBottom: 8, cursor: 'pointer' }}>← Dashboard</button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <h1 style={{ fontSize: 19, fontWeight: 750, color: '#302A35', margin: 0 }}>Parents & Contacts</h1>
              <p style={{ fontSize: 12, color: '#888', margin: '4px 0 0' }}>Manage parent email addresses and send Parent Portal access links.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button onClick={openAddParent} style={{ border: 0, borderRadius: 8, padding: '9px 12px', background: '#7B4F9B', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>+ Add Parent</button>
              <button onClick={loadParents} disabled={loading} style={{ border: 0, borderRadius: 8, padding: '9px 12px', background: '#F1EDF5', color: '#6D4290', fontWeight: 650, cursor: 'pointer' }}>Refresh</button>
            </div>
          </div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search parent, phone, email or student..." style={{ width: '100%', marginTop: 14, padding: 11, border: '1px solid #DDD7E3', borderRadius: 9, fontSize: 13, boxSizing: 'border-box' }} />
        </div>
      </div>

      <main style={{ maxWidth: 900, margin: '0 auto', padding: 16 }}>
        {notice && <div role="status" style={{ background: '#E8F5E9', color: '#256D32', padding: 11, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>{notice}</div>}
        {error && <div role="alert" style={{ background: '#FFEBEE', color: '#B71C1C', padding: 11, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ color: '#777', fontSize: 12 }}>{filtered.length} parent account(s) · {selectedParentIds.length} selected</div>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            <button type="button" onClick={sendSelectedPortalLinks} disabled={!selectedParents.length || bulkSending} style={{ border: 0, borderRadius: 7, padding: '9px 12px', background: selectedParents.length && !bulkSending ? '#7B4F9B' : '#E9E5EC', color: selectedParents.length && !bulkSending ? '#fff' : '#999', fontWeight: 700, cursor: selectedParents.length && !bulkSending ? 'pointer' : 'not-allowed' }}>{bulkSending ? 'Sending selected...' : 'Send Portal Links'}</button>
            <button type="button" onClick={exportSelectedParents} disabled={!selectedParents.length} style={{ border: '1px solid #DDD5E5', borderRadius: 7, padding: '9px 12px', background: '#fff', color: selectedParents.length ? '#6D4290' : '#999', fontWeight: 650, cursor: selectedParents.length ? 'pointer' : 'not-allowed' }}>Export Selected</button>
            <button type="button" onClick={clearSelection} disabled={!selectedParentIds.length} style={{ border: '1px solid #DDD5E5', borderRadius: 7, padding: '9px 12px', background: '#fff', color: '#6D4290', cursor: selectedParentIds.length ? 'pointer' : 'not-allowed' }}>Clear Selection</button>
          </div>
        </div>
        {loading ? (
          <div style={{ textAlign: 'center', color: '#888', padding: 45 }}>Loading parent contacts...</div>
        ) : filtered.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #ECE8EF', borderRadius: 12, padding: 35, textAlign: 'center', color: '#888', fontSize: 13 }}>No parent accounts found for this school.</div>
        ) : (
          <>
            <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #E8E2EC', borderRadius: 10 }}>
              <table style={{ width: '100%', minWidth: 980, borderCollapse: 'collapse', fontSize: 12, color: '#403747' }}>
                <thead>
                  <tr style={{ background: '#F3EFF6', textAlign: 'left' }}>
                    <th style={{ padding: '12px 10px', width: 38 }}><input type="checkbox" aria-label="Select all parents on this page" checked={allPageSelected} onChange={togglePageSelection} /></th>
                    <th style={{ padding: 12 }}>Parent / Guardian</th>
                    <th style={{ padding: 12 }}>Phone</th>
                    <th style={{ padding: 12 }}>Email</th>
                    <th style={{ padding: 12 }}>Linked Students</th>
                    <th style={{ padding: 12, minWidth: 290 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageParents.map((parent, index) => {
                    const id = String(parent.parent_account_id);
                    const selected = selectedParentIds.includes(id);
                    const eligible = Boolean(parent.email) && Number(parent.student_count || 0) > 0;
                    return (
                      <tr key={parent.parent_account_id} style={{ background: selected ? '#F8F3FC' : index % 2 ? '#FCFBFD' : '#fff', borderTop: '1px solid #EEEAF1' }}>
                        <td style={{ padding: '11px 10px' }}><input type="checkbox" aria-label={`Select ${parent.parent_name || 'parent'}`} checked={selected} onChange={() => toggleParentSelection(id)} /></td>
                        <td style={{ padding: 12, fontWeight: 700 }}>{parent.parent_name || 'Parent'}</td>
                        <td style={{ padding: 12, whiteSpace: 'nowrap' }}>{parent.phone || '—'}</td>
                        <td style={{ padding: 12, overflowWrap: 'anywhere' }}>{parent.email || <span style={{ color: '#999' }}>No email recorded</span>}</td>
                        <td style={{ padding: 12, maxWidth: 260 }}>
                          <div>{Number(parent.student_count || 0)} linked</div>
                          {parent.student_names && <div style={{ color: '#777', marginTop: 4, whiteSpace: 'normal' }}>{parent.student_names}</div>}
                          {Number(parent.inactive_student_count || 0) > 0 && <div style={{ color: '#888', marginTop: 3 }}>{Number(parent.inactive_student_count)} additional inactive link(s)</div>}
                        </td>
                        <td style={{ padding: 10 }}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => openEditor(parent)} style={{ border: 0, borderRadius: 6, padding: '7px 9px', background: '#7B4F9B', color: '#fff', cursor: 'pointer' }}>{parent.email ? 'Edit Email' : 'Add Email'}</button>
                            <button type="button" onClick={() => openStudentManager(parent)} style={{ border: '1px solid #DDD5E5', borderRadius: 6, padding: '7px 9px', background: '#fff', color: '#6D4290', cursor: 'pointer' }}>Manage Students</button>
                            <button type="button" onClick={() => sendPortalLink(parent)} disabled={!eligible || sendingId === parent.parent_account_id} style={{ border: 0, borderRadius: 6, padding: '7px 9px', background: eligible ? '#EEE8F4' : '#F1F1F1', color: eligible ? '#6D4290' : '#999', cursor: eligible ? 'pointer' : 'not-allowed' }}>{sendingId === parent.parent_account_id ? 'Sending...' : 'Send Portal Link'}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12, color: '#777', fontSize: 12 }}>
              <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span>
              <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                <button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1} style={{ padding: '7px 11px', border: '1px solid #DDD5E5', borderRadius: 6, background: '#fff', color: '#6D4290' }}>Previous</button>
                <span>Page {page} of {pageCount}</span>
                <button type="button" onClick={() => setPage(value => Math.min(pageCount, value + 1))} disabled={page >= pageCount} style={{ padding: '7px 11px', border: '1px solid #DDD5E5', borderRadius: 6, background: '#fff', color: '#6D4290' }}>Next</button>
              </div>
            </div>
          </>
        )}
      </main>

      {showAddParent && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !addingParent) setShowAddParent(false); }} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(20,15,25,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={createParent} style={{ width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 15px 50px rgba(0,0,0,0.2)' }}>
            <h2 style={{ fontSize: 18, fontWeight: 750, color: '#302A35', margin: '0 0 6px' }}>Add Parent Account</h2>
            <p style={{ fontSize: 12, color: '#777', margin: '0 0 15px' }}>The phone number identifies the parent account. If it already exists, the existing account will be reused.</p>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 650, color: '#555', marginBottom: 5 }}>Parent full name *</label>
            <input required value={newParent.full_name} onChange={e => setNewParent({ ...newParent, full_name: e.target.value })} placeholder="Parent or guardian name" style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, boxSizing: 'border-box', marginBottom: 11 }} />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 650, color: '#555', marginBottom: 5 }}>Phone number *</label>
            <input required value={newParent.phone} onChange={e => setNewParent({ ...newParent, phone: e.target.value })} placeholder="07... or 254..." autoComplete="tel" style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, boxSizing: 'border-box', marginBottom: 11 }} />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 650, color: '#555', marginBottom: 5 }}>Email (optional)</label>
            <input type="email" value={newParent.email} onChange={e => setNewParent({ ...newParent, email: e.target.value })} placeholder="parent@example.com" autoComplete="email" style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, boxSizing: 'border-box', marginBottom: 11 }} />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 650, color: '#555', marginBottom: 5 }}>Link to student *</label>
            <select required value={newParent.student_id} onChange={e => setNewParent({ ...newParent, student_id: e.target.value })} style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, background: '#fff', boxSizing: 'border-box', marginBottom: 11 }}>
              <option value="">Select a student</option>
              {schoolStudentsForAdd.map(student => <option key={student.student_id} value={student.student_id}>{student.full_name} · {student.student_id}{student.class_name ? ' · ' + student.class_name : ''}</option>)}
            </select>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 650, color: '#555', marginBottom: 5 }}>Relationship</label>
            <select value={newParent.relationship_type} onChange={e => setNewParent({ ...newParent, relationship_type: e.target.value })} style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, background: '#fff', boxSizing: 'border-box', marginBottom: 12 }}>
              {['Parent/Guardian', 'Mother', 'Father', 'Guardian', 'Grandparent', 'Other'].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <p style={{ fontSize: 11, color: '#777', lineHeight: 1.5, margin: '0 0 14px' }}>The new or matched parent will be linked as the primary contact for this student. Any previous primary designation for this student will be cleared.</p>
            {addParentError && <p role="alert" style={{ color: '#B3261E', fontSize: 12, margin: '0 0 12px' }}>{addParentError}</p>}
            <div style={{ display: 'flex', gap: 9 }}>
              <button type="button" disabled={addingParent} onClick={() => setShowAddParent(false)} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#F2F0F3', color: '#666' }}>Cancel</button>
              <button type="submit" disabled={addingParent || schoolStudentsForAdd.length === 0} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#7B4F9B', color: '#fff', fontWeight: 700 }}>{addingParent ? 'Saving...' : 'Create & Link Parent'}</button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setEditing(null); }} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(20,15,25,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={saveEmail} style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 15px 50px rgba(0,0,0,0.2)' }}>
            <h2 style={{ fontSize: 17, fontWeight: 750, color: '#302A35', margin: '0 0 5px' }}>Parent Email Address</h2>
            <p style={{ fontSize: 12, color: '#777', margin: '0 0 15px' }}>{editing.parent_name} · {editing.phone || 'No phone recorded'}</p>
            <label htmlFor="parent-email" style={{ display: 'block', fontSize: 12, color: '#555', fontWeight: 650, marginBottom: 6 }}>Email address</label>
            <input id="parent-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="parent@example.com" autoComplete="email" style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, boxSizing: 'border-box', fontSize: 14 }} />
            <p style={{ fontSize: 11, lineHeight: 1.5, color: '#888', margin: '9px 0 16px' }}>Email is an optional contact address used to receive the parent’s login OTP. Leave the field empty to remove the email.</p>
            {formError && <p role="alert" style={{ fontSize: 12, color: '#B71C1C', margin: '0 0 12px' }}>{formError}</p>}
            <div style={{ display: 'flex', gap: 9 }}>
              <button type="button" disabled={saving} onClick={() => setEditing(null)} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#F2F0F3', color: '#666', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={saving} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#7B4F9B', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{saving ? 'Saving...' : 'Save Email'}</button>
            </div>
          </form>
        </div>
      )}
      {managing && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !relationshipBusy) setManaging(null); }} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(20,15,25,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
          <section style={{ width: '100%', maxWidth: 720, maxHeight: '90vh', overflowY: 'auto', background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 15px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
              <div><h2 style={{ fontSize: 18, fontWeight: 750, color: '#302A35', margin: 0 }}>Manage Parent–Student Links</h2>
                <p style={{ fontSize: 12, color: '#777', margin: '5px 0 16px' }}>{managing.parent_name} · {managing.phone || 'No phone recorded'}</p></div>
              <button type="button" onClick={() => setManaging(null)} disabled={relationshipBusy} style={{ border: 0, background: 'none', color: '#777', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: '#51485B', margin: '0 0 9px' }}>Current relationships</h3>
            {relationshipBusy && relationshipRows.length === 0 ? <p style={{ color: '#888', fontSize: 12 }}>Loading relationships...</p> :
              relationshipRows.length === 0 ? <p style={{ color: '#888', fontSize: 12 }}>No relationship records found for this parent in this school.</p> : (
                <div style={{ display: 'grid', gap: 8, marginBottom: 18 }}>
                  {relationshipRows.map(student => <div key={student.relationship_id} style={{ border: '1px solid #ECE8EF', borderRadius: 9, padding: 11, display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                    <div style={{ minWidth: 0 }}><div style={{ color: '#302A35', fontWeight: 650, fontSize: 13 }}>{student.student_name}</div>
                      <div style={{ color: '#777', fontSize: 11, marginTop: 3 }}>{student.student_id} · {student.class_name || 'No class'} · {student.relationship_type || 'Parent/Guardian'}{Number(student.is_primary) ? ' · Primary contact' : ''}</div>
                      <div style={{ color: student.status === 'active' ? '#2E7D32' : '#A15C00', fontSize: 11, marginTop: 3 }}>{student.status === 'active' ? 'Active link' : 'Inactive link'} · Results: {Number(student.can_view_results) ? 'Yes' : 'No'} · Fees: {Number(student.can_view_fees) ? 'Yes' : 'No'}</div></div>
                    {student.status === 'active'
                      ? <button type="button" disabled={relationshipBusy} onClick={() => deactivateRelationship(student)} style={{ flexShrink: 0, border: '1px solid #E5CACA', borderRadius: 7, padding: '7px 9px', background: '#FFF8F8', color: '#B3261E', fontSize: 11, cursor: 'pointer' }}>Deactivate</button>
                      : <button type="button" disabled={relationshipBusy} onClick={() => activateRelationship(student)} style={{ flexShrink: 0, border: '1px solid #B9DCC1', borderRadius: 7, padding: '7px 9px', background: '#F2FBF4', color: '#256D32', fontSize: 11, cursor: 'pointer' }}>Reactivate</button>}
                  </div>)}
                </div>
              )}
            <div style={{ borderTop: '1px solid #EEEAF1', paddingTop: 15 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, color: '#51485B', margin: '0 0 9px' }}>Link another student</h3>
              <form onSubmit={linkStudent}>
                <input value={studentSearch} onChange={e => setStudentSearch(e.target.value)} placeholder="Search student by name, admission number or ID..." style={{ width: '100%', padding: 10, border: '1px solid #DDD7E3', borderRadius: 8, fontSize: 12, boxSizing: 'border-box', marginBottom: 8 }} />
                <select value={selectedStudentId} onChange={e => setSelectedStudentId(e.target.value)} required style={{ width: '100%', padding: 10, border: '1px solid #DDD7E3', borderRadius: 8, fontSize: 12, boxSizing: 'border-box', background: '#fff' }}>
                  <option value="">Select a student</option>
                  {availableStudents.map(student => <option key={student.student_id} value={student.student_id}>{student.full_name} · {student.student_id}{student.class_name ? ' · ' + student.class_name : ''}</option>)}
                </select>
                {availableStudents.length === 0 && <p style={{ fontSize: 11, color: '#888', margin: '6px 0' }}>No unlinked students match this search.</p>}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 9, marginTop: 10 }}>
                  <label style={{ fontSize: 11, color: '#555' }}>Relationship
                    <select value={relationshipType} onChange={e => setRelationshipType(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: 9, border: '1px solid #DDD7E3', borderRadius: 7, background: '#fff' }}>
                      {['Parent/Guardian', 'Mother', 'Father', 'Guardian', 'Grandparent', 'Other'].map(value => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11, color: '#555', display: 'flex', alignItems: 'center', gap: 7, paddingTop: 17 }}><input type="checkbox" checked={isPrimary} onChange={e => setIsPrimary(e.target.checked)} /> Primary contact for this student</label>
                  <label style={{ fontSize: 11, color: '#555', display: 'flex', alignItems: 'center', gap: 7 }}><input type="checkbox" checked={canViewResults} onChange={e => setCanViewResults(e.target.checked)} /> May view academic results</label>
                  <label style={{ fontSize: 11, color: '#555', display: 'flex', alignItems: 'center', gap: 7 }}><input type="checkbox" checked={canViewFees} onChange={e => setCanViewFees(e.target.checked)} /> May view fee information</label>
                </div>
                {relationshipError && <p role="alert" style={{ color: '#B3261E', fontSize: 12, margin: '10px 0 0' }}>{relationshipError}</p>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 9, marginTop: 15 }}>
                  <button type="button" disabled={relationshipBusy} onClick={() => setManaging(null)} style={{ border: 0, borderRadius: 8, padding: '10px 14px', background: '#F2F0F3', color: '#666', cursor: 'pointer' }}>Close</button>
                  <button type="submit" disabled={relationshipBusy || !selectedStudentId} style={{ border: 0, borderRadius: 8, padding: '10px 15px', background: '#7B4F9B', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{relationshipBusy ? 'Saving...' : 'Link Student'}</button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}
