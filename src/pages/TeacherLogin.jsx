import React, { useState } from 'react';
import OTPInput from '../components/OTPInput.jsx';
import { requestTeacherOtp, verifyTeacherOtp, selectTeacherSchool } from '../utils/api.js';
import TermsAcceptance from '../components/TermsAcceptance.jsx';

export default function TeacherLogin() {
  const [step, setStep] = useState('credential'); // credential → otp → school → terms
  const [credential, setCredential] = useState(''); // registered email address
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [termsMeta, setTermsMeta] = useState(null);

  async function handleRequestOtp(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await requestTeacherOtp(undefined, credential.trim());
      setSessionId(data.session_id);
      setStep('otp');
    } catch (err) {
      console.error('OTP request failed:', {
        status: err.response?.status,
        data: err.response?.data,
        message: err.message
      });
      const errorMsg = err.response?.data?.error || 
        (err.response?.status === 404 ? 'Teacher not found' : 
         err.response?.status === 400 ? 'Invalid email format' :
         err.message || 'Failed to send OTP. Check your email or phone.');
      setError(errorMsg);
    }
    setLoading(false);
  }

  async function handleVerify(code) {
    setLoading(true);
    setError('');
    try {
      const data = await verifyTeacherOtp(sessionId, code);
      sessionStorage.setItem('session_id', data.session_id);
      setSchools(data.schools || []);
      if ((data.schools || []).length === 1) {
        await handleSelectSchool(data.schools[0].school_id, data.session_id);
      } else {
        setStep('school');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid or expired code');
    }
    setLoading(false);
  }

  async function handleSelectSchool(schoolId, verificationSessionId = sessionId) {
    setLoading(true);
    setError('');
    try {
      const data = await selectTeacherSchool(verificationSessionId, schoolId);
      sessionStorage.setItem('session_id', data.session_id);
      sessionStorage.setItem('teacher_id', data.teacher_id);
      sessionStorage.setItem('school_id', data.school_id);
      sessionStorage.setItem('role', data.role || 'teacher');

      if (data.role === 'head' && data.terms?.required && data.terms.accepted === false) {
        setTermsMeta({ version: data.terms.version, accepted_at: data.terms.accepted_at });
        setStep('terms');
        setLoading(false);
        return;
      }
      window.location.hash = '#/home';
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to open the selected school');
    }
    setLoading(false);
  }

  function handleTermsAccepted() {
    setTermsMeta(null);
    setStep('otp' === step ? 'otp' : 'credential');
    window.location.hash = '#/home';
  }

  return (
    <div className="min-h-screen bg-[#f7f4fa] lg:grid lg:grid-cols-2">
      

      {step === 'terms' ? (
        <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 560 }}>
          <TermsAcceptance
            schoolId={sessionStorage.getItem('school_id')}
            version={termsMeta?.version}
            onAccepted={handleTermsAccepted}
            onBack={() => { setStep('credential'); setError(''); }}
          />
        </div>
      ) : (
        <>
        <aside className="relative hidden min-h-screen overflow-hidden bg-gradient-to-br from-[#38204f] via-[#5d3978] to-[#7b4f9b] px-10 py-12 text-white lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:justify-between xl:px-14">
   <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/10" />
   <div className="absolute -bottom-28 -left-20 h-96 w-96 rounded-full border border-white/10" />
   <div className="relative flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold">H</div><div><div className="text-lg font-semibold">CBC School Platform</div><div className="text-xs text-white/65">Headteacher workspace</div></div></div>
   <div className="relative max-w-lg py-12"><p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-white/65">Secure portal access</p><h1 className="text-4xl font-bold leading-tight xl:text-5xl">Your school, organised and moving forward.</h1><p className="mt-5 max-w-md text-base leading-7 text-white/75">Manage learners, staff, attendance and CBC assessment records in one place.</p><div className="mt-9 space-y-4"><div className="flex items-center gap-3 text-sm text-white/85"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs">✓</span>Manage learners and staff records</div><div className="flex items-center gap-3 text-sm text-white/85"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs">✓</span>Coordinate attendance and CBC assessments</div><div className="flex items-center gap-3 text-sm text-white/85"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs">✓</span>Keep school information up to date</div></div></div>
   <p className="relative text-xs text-white/55">CBC School Platform · Headteacher workspace</p>
 </aside><div className="relative z-10 mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10 lg:col-start-2">
          {/* Header */}
          <div className="mb-7 text-center lg:hidden">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl mb-4" style={{ backgroundColor: '#7B4F9B' }}>
              <span className="text-2xl font-bold text-white">E</span>
            </div>
            <h1 className="text-xl font-bold text-[#30213f]">CBC School Platform</h1>
            <p className="text-sm mt-1" style={{ color: '#81758b' }}>Headteacher Portal</p>
          </div>

          {/* Feature highlights */}
          <div className="hidden">
            <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.95)' }}>
              Free digital tools for Kenyan teachers. Track attendance, record CBC assessments, and generate report cards — offline first.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {['Offline attendance', 'CBC assessments', 'Report cards', 'Free for schools'].map(f => (
                <div key={f} className="flex items-center gap-1.5 px-3 py-2 rounded-lg" style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
                  <span style={{ color: '#81C784' }}>✓</span>
                  <span style={{ color: 'rgba(255,255,255,0.85)' }}>{f}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Login card */}
          <div className="rounded-3xl border border-[#ece5f1] bg-white p-7 shadow-[0_20px_60px_rgba(56,32,79,0.09)] sm:p-9"><div className="mb-7"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#8b6aa0]">Headteacher workspace</p><h2 className="text-3xl font-bold tracking-tight text-[#30213f]">{step === 'credential' ? 'Welcome back' : step === 'school' ? 'Choose your school' : 'Verify your account'}</h2><p className="mt-2 text-sm leading-6 text-[#766d7d]">Sign in securely to access your school workspace.</p></div>
            {step === 'credential' && (
              <form onSubmit={handleRequestOtp}>
                <label className="block text-sm font-medium mb-1.5" style={{ color: '#555' }}>
                  Email address
                </label>
                <input
                  type="email"
                  placeholder="you@your-school.co.ke"
                  value={credential}
                  onChange={e => setCredential(e.target.value)}
                  className="input-field mb-4"
                  autoFocus
                  autoComplete="email"
                  required
                />
                <button type="submit" disabled={loading} className="btn-primary">
                  {loading ? 'Sending OTP...' : 'Continue'}
                </button>
                <p className="text-xs text-center mt-3" style={{ color: '#aaa' }}>
                  Your school access is identified after you verify the email OTP
                </p>
              </form>
            )}

            {step === 'school' && (
              <div>
                <p className="text-sm mb-4 text-center text-[#766d7d]">
                  This email is registered with more than one school. Select the school you want to access.
                </p>
                <div className="space-y-3">
                  {schools.map(school => (
                    <button
                      key={school.school_id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSelectSchool(school.school_id)}
                      className="w-full rounded-xl border border-[#e8deef] p-4 text-left hover:border-[#7B4F9B] hover:bg-[#faf7fc] disabled:opacity-60"
                    >
                      <span className="block font-semibold text-[#30213f]">{school.school_name}</span>
                      <span className="mt-1 block text-xs text-[#766d7d]">Select to continue</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 'otp' && (
              <div>
                <p className="text-sm mb-1 text-center" style={{ color: '#666' }}>
                  Enter the code sent to
                </p>
                <p className="text-base font-semibold mb-5 text-center" style={{ color: '#7B4F9B' }}>
                  {credential}
                </p>
                <OTPInput onComplete={handleVerify} />
                <button
                  onClick={() => { setStep('credential'); setError(''); }}
                  className="w-full mt-3 text-center text-sm"
                  style={{ color: '#888' }}
                >
                  ← Use a different email address
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3 p-3 rounded-lg text-sm text-center" style={{ backgroundColor: '#FFEBEE', color: '#C62828' }}>
              {error}
            </div>
          )}
        </div>
        </>
      )}
    </div>
  );
}