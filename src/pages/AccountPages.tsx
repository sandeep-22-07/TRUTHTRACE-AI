import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.tsx';
import { Button, Input, PageHeader, Select, TableSkeleton } from '../components/ui.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { api, formatDateTime } from '../lib/api.ts';
import type { ActiveSessionItem, AnalysisMode, AuditLog, SafeUser } from '../types.ts';

export function ProfilePage() {
  const { user, updateUserLocally } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [roleTitle, setRoleTitle] = useState(user?.roleTitle || '');
  const [saving, setSaving] = useState(false);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch<{ user: SafeUser }>('/api/auth/profile', {
        fullName,
        organization,
        roleTitle,
      });
      updateUserLocally(res.user);
      notify('Profile updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestVerify = async () => {
    try {
      const res = await api.post<{ message: string; devVerificationToken?: string }>(
        '/api/auth/request-email-verification',
      );
      if (res.devVerificationToken) setVerifyToken(res.devVerificationToken);
      notify(res.message, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to request verification.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader title="User profile" description="Manage your investigator identity displayed on review records and PDF reports." />

      <div className="max-w-xl space-y-8">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Work email" value={user?.email || ''} disabled hint={user?.emailVerified ? 'Verified email address' : 'Email verification pending'} />
          <Input label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Organization" value={organization} onChange={(e) => setOrganization(e.target.value)} />
          <Input label="Role title" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
          <Button type="submit" loading={saving}>Save Profile</Button>
        </form>

        {!user?.emailVerified && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Email verification</h2>
            <p className="text-xs text-slate-600">
              Confirm your email address using an expiring verification token.
            </p>
            <Button size="sm" variant="secondary" onClick={requestVerify}>
              Generate Verification Token
            </Button>
            {verifyToken && (
              <div className="space-y-2 pt-2">
                <p className="font-mono text-xs break-all bg-white border border-slate-200 rounded p-2">
                  {verifyToken}
                </p>
                <Link
                  to={`/verify-email?token=${encodeURIComponent(verifyToken)}`}
                  className="text-xs font-semibold text-teal-800 hover:underline"
                >
                  Open verification confirmation →
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export function SettingsPage() {
  const { user, geminiAvailable, updateUserLocally, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AnalysisMode>(user?.preferences.defaultAnalysisMode || 'deterministic');
  const [notifyComplete, setNotifyComplete] = useState(
    user?.preferences.notifyOnAnalysisComplete ?? true,
  );
  const [notifyContradiction, setNotifyContradiction] = useState(
    user?.preferences.notifyOnContradiction ?? true,
  );
  const [saving, setSaving] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch<{ user: SafeUser }>('/api/auth/profile', {
        preferences: {
          defaultAnalysisMode: mode,
          notifyOnAnalysisComplete: notifyComplete,
          notifyOnContradiction: notifyContradiction,
        },
      });
      updateUserLocally(res.user);
      notify('Account preferences saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await api.del('/api/account', { password: deletePassword });
      await logout();
      notify('Account and associated data deleted.', 'info');
      navigate('/');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete account.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout>
      <PageHeader title="Account settings" description="Configure analysis defaults, notifications, data export, and account lifecycle." />

      <div className="max-w-2xl space-y-10">
        <form onSubmit={handleSave} className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Workspace preferences</h2>
          <Select
            label="Default analysis engine"
            value={mode}
            onChange={(e) => setMode(e.target.value as AnalysisMode)}
          >
            <option value="deterministic">Deterministic Rules (Local, no API key required)</option>
            <option value="gemini" disabled={!geminiAvailable}>
              {geminiAvailable ? 'Deterministic + Gemini AI' : 'Gemini AI (server key not configured)'}
            </option>
          </Select>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyComplete}
              onChange={(e) => setNotifyComplete(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            Notify me when investigation analyses complete
          </label>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyContradiction}
              onChange={(e) => setNotifyContradiction(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            Highlight potential contradictions in notifications
          </label>

          <Button type="submit" loading={saving}>Save Preferences</Button>
        </form>

        <div className="border-t border-slate-200 pt-8 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Export account data</h2>
          <p className="text-sm text-slate-600">
            Download a JSON archive containing your investigations, claims, findings, human reviews, and audit log metadata.
          </p>
          <Button
            variant="secondary"
            onClick={() => api.downloadFile('/api/account/export', 'truthtrace-account-export.json')}
          >
            <Download className="h-4 w-4" />
            Download JSON Export
          </Button>
        </div>

        <form onSubmit={handleDeleteAccount} className="border-t border-slate-200 pt-8 space-y-4">
          <h2 className="text-base font-semibold text-red-700">Delete account</h2>
          <p className="text-sm text-slate-600">
            Permanently deletes your profile, active sessions, uploaded files, analyses, reviews, and generated PDF reports. Enter your current password to confirm.
          </p>
          <Input
            label="Confirm current password"
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
          <Button type="submit" variant="danger" loading={deleting}>
            <Trash2 className="h-4 w-4" />
            Permanently Delete Account
          </Button>
        </form>
      </div>
    </AppLayout>
  );
}

export function SecuritySettingsPage() {
  const { notify } = useToast();
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changing, setChanging] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([
        api.get<{ sessions: ActiveSessionItem[] }>('/api/auth/sessions'),
        api.get<{ items: AuditLog[] }>('/api/auth/audit-logs?limit=25'),
      ]);
      setSessions(sRes.sessions);
      setAuditLogs(aRes.items);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load security settings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setChanging(true);
    try {
      await api.post('/api/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify('Password updated and other active sessions revoked.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to change password.', 'error');
    } finally {
      setChanging(false);
    }
  };

  const revokeSession = async (id: string) => {
    try {
      await api.del(`/api/auth/sessions/${id}`);
      notify('Session revoked.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to revoke session.', 'error');
    }
  };

  const revokeOthers = async () => {
    try {
      const res = await api.post<{ message: string }>('/api/auth/sessions/revoke-others');
      notify(res.message, 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to revoke sessions.', 'error');
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Security settings"
        description="Rotate your password, review active device sessions, and inspect your account security audit log."
      />

      <div className="space-y-10">
        {/* Change password */}
        <section className="max-w-lg space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-semibold">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            Change password
          </div>
          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <Input label="Current password" type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            <Input label="New password" type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Min 8 characters, letters & numbers" />
            <Input label="Confirm new password" type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            <Button type="submit" loading={changing}>Update Password</Button>
          </form>
        </section>

        {/* Active sessions */}
        <section className="space-y-4 border-t border-slate-200 pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Active sessions ({sessions.length})</h2>
            <Button size="sm" variant="secondary" onClick={revokeOthers} disabled={sessions.length <= 1}>
              Sign Out Other Devices
            </Button>
          </div>
          {loading ? (
            <TableSkeleton rows={2} />
          ) : (
            <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-200">
              {sessions.map((s) => (
                <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {s.isCurrent ? 'Current session · ' : ''}
                      {s.userAgent || 'Browser session'}
                    </p>
                    <p className="font-mono text-slate-500 tabular-nums">
                      IP: {s.ipAddress || 'local'} · Last seen: {formatDateTime(s.lastSeenAt)} · Expires: {formatDateTime(s.expiresAt)}
                    </p>
                  </div>
                  {!s.isCurrent && (
                    <Button size="sm" variant="ghost" onClick={() => revokeSession(s.id)}>
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Security Audit Logs */}
        <section className="space-y-4 border-t border-slate-200 pt-8">
          <h2 className="text-base font-semibold text-slate-900">Security & activity audit trail</h2>
          {loading ? (
            <TableSkeleton rows={4} />
          ) : (
            <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Details</th>
                    <th className="px-4 py-2.5">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {log.ipAddress || 'local'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
