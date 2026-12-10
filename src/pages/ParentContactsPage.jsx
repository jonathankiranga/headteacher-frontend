import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api.js';

export default function ParentContactsPage() {
  const navigate = useNavigate();
  const schoolId = sessionStorage.getItem('school_id');
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parents;
    return parents.filter(p =>
      [p.parent_name, p.phone, p.email, p.student_names].some(v => String(v || '').toLowerCase().includes(q))
    );
  }, [parents, search]);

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
            <button onClick={loadParents} disabled={loading} style={{ border: 0, borderRadius: 8, padding: '9px 12px', background: '#F1EDF5', color: '#6D4290', fontWeight: 650, cursor: 'pointer' }}>Refresh</button>
          </div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search parent, phone, email or student..." style={{ width: '100%', marginTop: 14, padding: 11, border: '1px solid #DDD7E3', borderRadius: 9, fontSize: 13, boxSizing: 'border-box' }} />
        </div>
      </div>

      <main style={{ maxWidth: 900, margin: '0 auto', padding: 16 }}>
        {notice && <div role="status" style={{ background: '#E8F5E9', color: '#256D32', padding: 11, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>{notice}</div>}
        {error && <div role="alert" style={{ background: '#FFEBEE', color: '#B71C1C', padding: 11, borderRadius: 8, marginBottom: 12, fontSize: 13 }}>{error}</div>}
        <div style={{ color: '#777', fontSize: 12, marginBottom: 10 }}>{filtered.length} parent account{filtered.length === 1 ? '' : 's'}</div>
        {loading ? (
          <div style={{ textAlign: 'center', color: '#888', padding: 45 }}>Loading parent contacts...</div>
        ) : filtered.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #ECE8EF', borderRadius: 12, padding: 35, textAlign: 'center', color: '#888', fontSize: 13 }}>No parent accounts linked to active students in this school.</div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {filtered.map(parent => (
              <section key={parent.parent_account_id} style={{ background: '#fff', border: '1px solid #ECE8EF', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: '#302A35', fontWeight: 700, fontSize: 14 }}>{parent.parent_name || 'Parent'}</div>
                    <div style={{ color: '#777', fontSize: 12, marginTop: 4 }}>{parent.phone || 'No phone recorded'}</div>
                    <div style={{ color: '#51485B', fontSize: 13, marginTop: 7, overflowWrap: 'anywhere' }}>{parent.email || 'No email address recorded'}</div>
                    <div style={{ marginTop: 6, fontSize: 11, color: parent.email_verified_at ? '#2E7D32' : '#A15C00' }}>
                      {parent.email ? (parent.email_verified_at ? 'Email verified' : 'Email not verified') : 'Email not provided'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 11, color: '#777' }}>{Number(parent.student_count || 0)} student(s)</div>
                </div>
                {parent.student_names && <div style={{ borderTop: '1px solid #F0EDF2', marginTop: 11, paddingTop: 9, color: '#777', fontSize: 12 }}>Linked students: {parent.student_names}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  <button onClick={() => openEditor(parent)} style={{ border: '1px solid #DDD5E5', borderRadius: 8, padding: '8px 11px', background: '#fff', color: '#6D4290', fontSize: 12, fontWeight: 650, cursor: 'pointer' }}>Manage Email</button>
                  <button onClick={() => sendPortalLink(parent)} disabled={!parent.email || sendingId === parent.parent_account_id} style={{ border: 0, borderRadius: 8, padding: '8px 11px', background: !parent.email ? '#EEE' : '#7B4F9B', color: !parent.email ? '#999' : '#fff', fontSize: 12, fontWeight: 650, cursor: parent.email ? 'pointer' : 'not-allowed' }}>
                    {sendingId === parent.parent_account_id ? 'Sending...' : 'Send Parent Portal Link'}
                  </button>
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {editing && (
        <div role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setEditing(null); }} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(20,15,25,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={saveEmail} style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 15px 50px rgba(0,0,0,0.2)' }}>
            <h2 style={{ fontSize: 17, fontWeight: 750, color: '#302A35', margin: '0 0 5px' }}>Parent Email Address</h2>
            <p style={{ fontSize: 12, color: '#777', margin: '0 0 15px' }}>{editing.parent_name} · {editing.phone || 'No phone recorded'}</p>
            <label htmlFor="parent-email" style={{ display: 'block', fontSize: 12, color: '#555', fontWeight: 650, marginBottom: 6 }}>Email address</label>
            <input id="parent-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="parent@example.com" autoComplete="email" style={{ width: '100%', padding: 11, border: '1px solid #D9D2DF', borderRadius: 8, boxSizing: 'border-box', fontSize: 14 }} />
            <p style={{ fontSize: 11, lineHeight: 1.5, color: '#888', margin: '9px 0 16px' }}>Entering an email does not verify it. The parent must complete OTP verification before using that email to sign in. Leave the field empty to remove the email.</p>
            {formError && <p role="alert" style={{ fontSize: 12, color: '#B71C1C', margin: '0 0 12px' }}>{formError}</p>}
            <div style={{ display: 'flex', gap: 9 }}>
              <button type="button" disabled={saving} onClick={() => setEditing(null)} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#F2F0F3', color: '#666', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={saving} style={{ flex: 1, padding: 11, border: 0, borderRadius: 8, background: '#7B4F9B', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{saving ? 'Saving...' : 'Save Email'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
