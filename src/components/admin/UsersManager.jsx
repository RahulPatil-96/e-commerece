import { useEffect, useState, useMemo } from 'react';
import { Trash2, Plus, X, Search, UserCheck, ShieldCheck, Lock, History, ArrowRight } from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { isAdminRole, isSuperAdminRole, normalizeRole, ROLE_LABELS } from '@/lib/roles';
import { useToast } from '@/components/ui/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

const ROLE_ORDER = { retail: 1, wholesale: 2, admin: 3, super_admin: 4 };

const ROLE_BADGE_STYLES = {
  super_admin: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  admin: 'bg-accent-soft text-accent border-accent/30',
  wholesale: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  retail: 'bg-secondary text-muted-foreground border-border/60',
};

export default function UsersManager() {
  const { user: currentUser } = useAuth();
  const actorIsSuperAdmin = isSuperAdminRole(currentUser?.role);

  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [viewMode, setViewMode] = useState('users'); // 'users' | 'audit'
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('retail');
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confirm, setConfirm] = useState(/** @type {null | { type: 'role' | 'verify' | 'delete', user: any, nextRole?: string }} */ (null));
  const [confirmLoading, setConfirmLoading] = useState(false);
  const { toast } = useToast();

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiClient.entities.User.list();
      setUsers(
        Array.isArray(data)
          ? data.map((u) => ({ ...u, role: normalizeRole(u.role) }))
          : []
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const data = await apiClient.entities.User.auditLogs(100);
      setAuditLogs(Array.isArray(data) ? data : []);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    loadAuditLogs();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiClient.entities.User.create({ email: newEmail, password: newPassword, role: newRole });
      toast({ title: 'User account created successfully' });
      setModalOpen(false);
      setNewEmail('');
      setNewPassword('');
      setNewRole('retail');
      loadUsers();
    } catch (err) {
      toast({ title: 'Failed to create user', description: err instanceof Error ? err.message : 'Error creating user', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = (user, nextRole) => {
    const currentRole = normalizeRole(user.role);
    if (!nextRole || nextRole === currentRole) return;
    setConfirm({ type: 'role', user, nextRole });
  };

  const handleVerifyUser = (user) => {
    setConfirm({ type: 'verify', user });
  };

  const handleDeleteUser = (user) => {
    setConfirm({ type: 'delete', user });
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmLoading(true);
    const { type, user, nextRole } = confirm;
    try {
      if (type === 'role') {
        await apiClient.entities.User.updateRole(user.id, nextRole || 'retail');
        toast({ title: `Role updated to ${ROLE_LABELS[nextRole || 'retail']}` });
        loadAuditLogs();
      } else if (type === 'verify') {
        await apiClient.entities.User.verify(user.id);
        toast({ title: 'User verified', description: `${user.email} is now verified.` });
      } else if (type === 'delete') {
        await apiClient.entities.User.delete(user.id);
        toast({ title: 'User deleted' });
      }
      loadUsers();
      setConfirm(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      toast({
        title: type === 'verify' ? 'Failed to verify user' : type === 'delete' ? 'Failed to delete user' : 'Failed to update user role',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setConfirmLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const role = normalizeRole(u.role);
      if (roleFilter !== 'all' && role !== roleFilter) return false;
      if (statusFilter === 'verified' && !u.is_verified) return false;
      if (statusFilter === 'pending' && u.is_verified) return false;
      const q = search.trim().toLowerCase();
      if (q) {
        const haystack = [String(u.id), u.email, u.first_name, u.last_name, role, ROLE_LABELS[role]]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const roleCounts = useMemo(() => {
    const counts = { retail: 0, wholesale: 0, admin: 0, super_admin: 0 };
    users.forEach((u) => {
      const r = normalizeRole(u.role);
      if (r in counts) counts[r] += 1;
    });
    return counts;
  }, [users]);

  const availableAssignRoles = actorIsSuperAdmin
    ? ['retail', 'wholesale', 'admin', 'super_admin']
    : ['retail', 'wholesale'];

  const isPromotion = confirm?.type === 'role'
    && ROLE_ORDER[confirm.nextRole || 'retail'] > ROLE_ORDER[normalizeRole(confirm.user?.role)];

  if (loading) {
    return <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-secondary animate-pulse rounded-2xl" />)}</div>;
  }

  return (
    <div className="space-y-6">
      {/* Authority Info Banner + Role Breakdown */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-soft">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">
              {actorIsSuperAdmin ? 'Super Admin Authority' : 'Admin Authority'}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {actorIsSuperAdmin
                ? 'You can promote or demote any user across Retail, Wholesale, Admin, and Super Admin roles.'
                : 'You can promote and demote users between Retail and Wholesale. Admin and Super Admin roles require Super Admin access.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
          {(['super_admin', 'admin', 'wholesale', 'retail']).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setViewMode('users');
                setRoleFilter(roleFilter === r ? 'all' : r);
              }}
              className={`px-3 py-1 rounded-full border transition-colors ${
                roleFilter === r ? 'ring-2 ring-accent ' : ''
              }${ROLE_BADGE_STYLES[r]}`}
            >
              {ROLE_LABELS[r]}: {roleCounts[r]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts by email or role..."
              className="w-full pl-11 pr-4 py-2.5 rounded-full bg-card border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent shadow-soft"
            />
          </div>

          <div className="inline-flex items-center rounded-full bg-secondary p-1 border border-border text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('users')}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'users' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Users ({users.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('audit');
                loadAuditLogs();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'audit' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <History className="w-3.5 h-3.5 text-accent" />
              Audit Log ({auditLogs.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {viewMode === 'users' && (
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="All Roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="super_admin">Super Admins</SelectItem>
                <SelectItem value="admin">Admins</SelectItem>
                <SelectItem value="wholesale">Wholesale</SelectItem>
                <SelectItem value="retail">Retail</SelectItem>
              </SelectContent>
            </Select>
          )}

          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-full text-xs font-semibold uppercase tracking-wider hover:bg-accent hover:text-accent-foreground transition-all shadow-lift"
          >
            <Plus className="w-4 h-4" /> Add User
          </button>
        </div>
      </div>

      {viewMode === 'users' ? (
        /* Users Data Table (single inline Role dropdown column) */
        <div className="overflow-x-auto border border-border/80 rounded-3xl bg-card shadow-soft">
          <table className="w-full text-xs min-w-[700px]">
            <thead className="bg-secondary/60 border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
              <tr>
                <th className="text-left px-5 py-4">Account</th>
                <th className="text-left px-5 py-4">Role</th>
                <th className="text-left px-5 py-4">Verification</th>
                <th className="text-left px-5 py-4">Created Date</th>
                <th className="text-center px-5 py-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredUsers.map((u) => {
                const role = normalizeRole(u.role);
                const isSelf = String(u.id) === String(currentUser?.id);
                const canManageTarget = !isSelf && (actorIsSuperAdmin || !isAdminRole(role));

                return (
                  <tr key={u.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground">{u.email}</span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                            You
                          </span>
                        )}
                      </div>
                      {(u.first_name || u.last_name) && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {[u.first_name, u.last_name].filter(Boolean).join(' ')}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      {canManageTarget ? (
                        <Select value={role} onValueChange={(nextRole) => handleRoleChange(u, nextRole)}>
                          <SelectTrigger
                            aria-label={`Role for ${u.email}`}
                            className={`w-40 h-8 text-[11px] font-bold uppercase tracking-wider rounded-full border ${ROLE_BADGE_STYLES[role]}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableAssignRoles.map((r) => (
                              <SelectItem key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full border ${ROLE_BADGE_STYLES[role]}`}
                          title={isSelf ? 'You cannot change your own role' : 'Managed by Super Admin'}
                        >
                          <Lock className="w-3 h-3" />
                          {ROLE_LABELS[role]}
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${u.is_verified ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                        <UserCheck className="w-3.5 h-3.5" /> {u.is_verified ? 'Verified' : 'Pending'}
                      </span>
                      {!u.is_verified && canManageTarget && (
                        <button
                          onClick={() => handleVerifyUser(u)}
                          className="mt-1.5 block text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-accent/40 text-accent hover:bg-accent-soft transition-colors"
                        >
                          Verify Now
                        </button>
                      )}
                    </td>

                    <td className="px-5 py-4 text-muted-foreground font-medium">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '—'}
                    </td>

                    <td className="px-5 py-4 text-center">
                      {canManageTarget ? (
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="p-2 text-muted-foreground hover:text-destructive transition-colors"
                          aria-label={`Delete ${u.email}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground/50">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground text-xs">
                    No users match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Role Change Audit Log Table */
        <div className="overflow-x-auto border border-border/80 rounded-3xl bg-card shadow-soft">
          <table className="w-full text-xs min-w-[700px]">
            <thead className="bg-secondary/60 border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
              <tr>
                <th className="text-left px-5 py-4">Timestamp</th>
                <th className="text-left px-5 py-4">Changed By (Actor)</th>
                <th className="text-left px-5 py-4">Target User</th>
                <th className="text-left px-5 py-4">Role Transition</th>
                <th className="text-left px-5 py-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {auditLoading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground text-xs">
                    Loading audit log...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground text-xs">
                    No role changes recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-5 py-3.5 text-muted-foreground whitespace-nowrap">
                      {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-foreground">
                      {log.actor_email || (log.actor_id ? `User #${log.actor_id}` : 'System')}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-foreground">
                      {log.target_email || (log.target_user_id ? `User #${log.target_user_id}` : 'Deleted User')}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="inline-flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[normalizeRole(log.old_role)]}`}>
                          {ROLE_LABELS[normalizeRole(log.old_role)]}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${ROLE_BADGE_STYLES[normalizeRole(log.new_role)]}`}>
                          {ROLE_LABELS[normalizeRole(log.new_role)]}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {log.reason || 'Manual role update'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={() => setModalOpen(false)}>
          <div className="relative bg-card border border-border/80 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border/60">
              <h3 className="font-serif-display text-xl font-bold">Register New Account</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div>
                <label className="font-bold uppercase tracking-wider text-muted-foreground block mb-1">Email Address *</label>
                <input required type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 font-medium focus:outline-none focus:ring-2 focus:ring-accent" />
              </div>

              <div>
                <label className="font-bold uppercase tracking-wider text-muted-foreground block mb-1">Temporary Password *</label>
                <input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 font-medium focus:outline-none focus:ring-2 focus:ring-accent" />
              </div>

              <div>
                <label className="font-bold uppercase tracking-wider text-muted-foreground block mb-1">System Role</label>
                <Select value={newRole} onValueChange={setNewRole}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableAssignRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="flex-1 border border-border/80 py-3 rounded-full font-semibold">Cancel</button>
                <button type="submit" disabled={creating} className="flex-1 bg-primary text-primary-foreground py-3 rounded-full font-semibold hover:bg-accent">{creating ? 'Creating...' : 'Create Account'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branded Confirmation Dialog */}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm?.type === 'delete'
            ? 'Delete User'
            : confirm?.type === 'verify'
              ? 'Verify User'
              : confirm?.type === 'role'
                ? `${isPromotion ? 'Promote' : 'Demote'} to ${ROLE_LABELS[confirm.nextRole || 'retail']}`
                : 'Confirm Action'
        }
        description={
          confirm?.type === 'delete'
            ? `Are you sure you want to permanently delete ${confirm.user.email}? This action cannot be undone.`
            : confirm?.type === 'verify'
              ? `Verify ${confirm.user.email} and bypass email verification?`
              : confirm?.type === 'role'
                ? `Change ${confirm.user.email} from ${ROLE_LABELS[normalizeRole(confirm.user.role)]} to ${ROLE_LABELS[confirm.nextRole || 'retail']}?`
                : ''
        }
        confirmLabel={
          confirm?.type === 'delete'
            ? 'Delete'
            : confirm?.type === 'verify'
              ? 'Verify'
              : confirm?.type === 'role'
                ? (isPromotion ? 'Promote' : 'Demote')
                : 'Confirm'
        }
        destructive={confirm?.type === 'delete'}
        loading={confirmLoading}
        onConfirm={runConfirm}
      />
    </div>
  );
}
