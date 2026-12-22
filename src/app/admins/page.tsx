"use client";

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ShieldCheck, UserPlus, Trash2, Loader2, Mail, User, Lock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface AdminAccount {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin';
  disabled: boolean;
  createdBy: string | null;
  createdAt: string;
}

export default function AdminsPage() {
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [currentEmail, setCurrentEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'admin' });
  const { toast } = useToast();

  const loadAdmins = async () => {
    setLoading(true);
    try {
      const [adminsRes, meRes] = await Promise.all([
        fetch('/api/admins'),
        fetch('/api/auth/me'),
      ]);
      const adminsData = await adminsRes.json();
      if (Array.isArray(adminsData.admins)) {
        setAdmins(adminsData.admins);
      }
      if (meRes.ok) {
        const me = await meRes.json();
        setCurrentEmail(me.email || '');
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Failed to load admins',
        description: 'Check your MongoDB connection.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not create admin.');
      }

      toast({
        title: 'Admin Added',
        description: `${data.admin.email} can now sign in at /admin/login.`,
      });
      setForm({ name: '', email: '', password: '', role: 'admin' });
      setDialogOpen(false);
      loadAdmins();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Create Failed',
        description: err?.message || 'Could not add admin account.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (admin: AdminAccount) => {
    if (!confirm(`Remove admin access for ${admin.email}?`)) return;
    try {
      const res = await fetch(`/api/admins?id=${encodeURIComponent(admin.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not remove admin.');
      }
      toast({
        title: 'Admin Removed',
        description: `${admin.email} no longer has admin access.`,
      });
      loadAdmins();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not remove admin.',
      });
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-primary" />
            Admin Team
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Add or remove staff and field officers who can access the Admin Portal.
          </p>
        </div>

        <Button onClick={() => setDialogOpen(true)} className="rounded-xl gap-2 w-fit">
          <UserPlus className="w-4 h-4" />
          Add Admin
        </Button>
      </div>

      <Card className="rounded-2xl border-border/80 shadow-sm">
        <CardHeader className="bg-muted/30 border-b border-border/70">
          <CardTitle className="text-base font-bold">
            Active Admin Accounts ({admins.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Passwords are stored as salted scrypt hashes in MongoDB (<code className="font-mono">admins</code> collection). You can sign in with any account below or your bootstrap <code className="font-mono">ADMIN_EMAIL</code> env account.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : admins.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No additional admins in MongoDB yet. Click <strong>Add Admin</strong> to create your first team account.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {admins.map((admin) => (
                <div
                  key={admin.id}
                  className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground truncate">{admin.name}</span>
                      <Badge variant={admin.role === 'superadmin' ? 'default' : 'secondary'} className="text-[10px]">
                        {admin.role}
                      </Badge>
                      {admin.email.toLowerCase() === currentEmail.toLowerCase() && (
                        <Badge variant="outline" className="text-[10px] text-emerald-700 border-emerald-300">
                          You
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground font-mono truncate">{admin.email}</p>
                    {admin.createdBy && (
                      <p className="text-[11px] text-muted-foreground">
                        Added by {admin.createdBy}
                      </p>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(admin)}
                    disabled={admin.email.toLowerCase() === currentEmail.toLowerCase()}
                    className="rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 w-fit"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Admin Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Admin</DialogTitle>
            <DialogDescription>
              Create a new staff account for signing in at <code className="font-mono">/admin/login</code>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  required
                  placeholder="e.g., Priya Sharma"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="pl-10 rounded-xl h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  required
                  type="email"
                  placeholder="priya@agriassist.org"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className="pl-10 rounded-xl h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Password (min 8 chars)</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  required
                  minLength={8}
                  type="password"
                  placeholder="Strong password"
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  className="pl-10 rounded-xl h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Role</label>
              <Select value={form.role} onValueChange={(role) => setForm((p) => ({ ...p, role }))}>
                <SelectTrigger className="rounded-xl h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="superadmin">Superadmin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl gap-2" disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Admin
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
