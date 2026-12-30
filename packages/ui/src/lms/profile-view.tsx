import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Check, Mail, ShieldCheck } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { UserSummary } from '@lms/shared';
import { Button } from '../components/button.js';
import { Input } from '../components/form-controls.js';
import { toast } from '../components/toast.js';

export interface ProfileViewProps {
  api: LmsClient;
  currentUser: UserSummary;
  onUserUpdated: (user: UserSummary) => void;
}

function ProfileAvatar({ user }: { user: UserSummary }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user.avatarUrl]);

  const firstLetter = (user.name.trim()[0] || user.email.trim()[0] || 'U').toUpperCase();

  if (user.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-16 w-16 shrink-0 rounded-full border border-[#e4e7ec] object-cover"
      />
    );
  }

  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#e4e7ec] bg-[#5b3df5] text-xl font-bold text-white">
      {firstLetter}
    </span>
  );
}

function formatRoleLabel(role: UserSummary['role']): string {
  if (role === 'teacher') return 'Instructor';
  if (role === 'admin') return 'Administrator';
  return 'Student';
}

export function ProfileView({ api, currentUser, onUserUpdated }: ProfileViewProps) {
  const [name, setName] = useState(currentUser.name);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(currentUser.name);
  }, [currentUser.name]);

  const trimmed = name.trim();
  const isDirty = trimmed.length >= 2 && trimmed !== currentUser.name;

  const joinedDate = (() => {
    const d = new Date(currentUser.createdAt);
    if (Number.isNaN(d.getTime())) return 'Active member';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  })();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isDirty) return;
    setSaving(true);
    try {
      const res = await api.updateProfile({ name: trimmed });
      onUserUpdated(res.user);
      toast.success('Profile updated');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col space-y-8 pb-0 pt-1">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6d28d2]">
          Account
        </p>
        <h2 className="text-xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-2xl">
          My Profile
        </h2>
        <p className="text-sm text-[#6a6f73]">
          View your account details and update your display name.
        </p>
      </div>

      <div className="flex w-full flex-1 flex-col space-y-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-[#eaecf0] pb-6">
          <ProfileAvatar user={currentUser} />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-[#101828]">{currentUser.name}</h3>
              <span className="inline-flex items-center rounded-full border border-[#d1d7dc] bg-[#f9fafb] px-2.5 py-0.5 text-[11px] font-semibold text-[#344054]">
                {formatRoleLabel(currentUser.role)}
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-[#667085]">
              <Mail className="h-3.5 w-3.5" />
              <span>{currentUser.email}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-bold text-[#101828]">Display Name</label>
              <Input
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Email Address</label>
              <Input
                readOnly
                value={currentUser.email}
                className="cursor-default bg-[#f9fafb] text-[#475467]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Role</label>
              <Input
                readOnly
                value={formatRoleLabel(currentUser.role)}
                className="cursor-default bg-[#f9fafb] text-[#475467]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Sign-in Method</label>
              <div className="flex h-10 items-center gap-2 rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] px-3 text-xs font-medium text-[#475467]">
                <ShieldCheck className="h-4 w-4 text-[#15803d]" />
                <span>{currentUser.googleLinked ? 'Google Sign-In' : 'Email & Password'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#101828]">Member Since</label>
              <div className="flex h-10 items-center gap-2 rounded-[8px] border border-[#e4e7ec] bg-[#f9fafb] px-3 text-xs font-medium text-[#475467]">
                <Calendar className="h-4 w-4 text-[#667085]" />
                <span>{joinedDate}</span>
              </div>
            </div>
          </div>

          <div className="mt-auto flex justify-end border-t border-[#eaecf0] pt-3">
            <Button type="submit" size="sm" disabled={!isDirty || saving}>
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
