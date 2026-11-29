import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  Save,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {Language, UserProfile} from '../types';
import {translations} from '../i18n';
import {isSupabaseConfigured, sanitizeExternalUrl, supabase} from '../lib/supabase';
import {logUserActivity, upsertProfile, type DbProfile} from '../lib/supabaseDb';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  user: UserProfile | null;
  profile: DbProfile | null;
  onProfileUpdated: (profile: DbProfile) => void;
  onLogout: () => Promise<void> | void;
}

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

function getFallbackInitial(name?: string | null, email?: string | null): string {
  const source = (name || email || 'U').trim();
  return source.charAt(0).toUpperCase() || 'U';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  lang,
  user,
  profile,
  onProfileUpdated,
  onLogout,
}) => {
  const t = translations[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [channelName, setChannelName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Profile editor state (when signed in)
  const [editFullName, setEditFullName] = useState('');
  const [editChannelName, setEditChannelName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setInfoMsg(null);
      setProfileSavedMsg(null);
      setProfileError(null);
      if (user) {
        setEditFullName(profile?.full_name ?? user.name ?? '');
        setEditChannelName(profile?.channel_name ?? '');
        setAvatarUrl(profile?.avatar_url ?? null);
      } else {
        setChannelName('');
      }
    }
  }, [open, user, profile]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!isSupabaseConfigured) {
      setError(
        lang === 'bn'
          ? 'SUPABASE_URL এবং SUPABASE_PUBLISHABLE_KEY এনভায়রনমেন্ট ভ্যারিয়েবল কনফিগার করা নেই।'
          : 'SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY environment variables are not configured.',
      );
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim();
      if (mode === 'register') {
        const cleanName = name.trim();
        const cleanChannel = channelName.trim() || null;
        const {data, error: signUpError} = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              channel_name: cleanChannel,
            },
          },
        });
        if (signUpError) throw signUpError;

        if (data.user && data.session) {
          const savedProfile = await upsertProfile(data.user.id, {
            full_name: cleanName,
            channel_name: cleanChannel,
          }).catch(() => null);
          if (savedProfile) {
            onProfileUpdated(savedProfile);
          }
          await logUserActivity(data.user.id, {
            activity_type: 'user_signed_up',
            description: `Created creator account (${cleanEmail})`,
            entity_type: 'profiles',
            entity_id: data.user.id,
          });
          setName('');
          setChannelName('');
          setEmail('');
          setPassword('');
          onClose();
        } else {
          setInfoMsg(t.supabase.confirmEmailNotice);
          setMode('login');
          setPassword('');
        }
      } else {
        const {data, error: signInError} = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInError) throw signInError;
        if (data.user) {
          await logUserActivity(data.user.id, {
            activity_type: 'user_signed_in',
            description: `Signed in as ${cleanEmail}`,
            entity_type: 'profiles',
            entity_id: data.user.id,
          });
        }
        setEmail('');
        setPassword('');
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file || !user) return;

    setProfileError(null);
    setProfileSavedMsg(null);

    const ext = ALLOWED_IMAGE_TYPES[file.type];
    if (!ext) {
      setProfileError(t.supabase.invalidPhotoType);
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setProfileError(t.supabase.invalidPhotoSize);
      return;
    }

    setUploadingAvatar(true);
    try {
      const filePath = `${user.id}/avatar-${Date.now()}.${ext}`;
      const {error: uploadError} = await supabase.storage
        .from('avatars')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
          contentType: file.type,
        });

      if (uploadError) throw uploadError;

      const publicUrl = supabase.storage.from('avatars').getPublicUrl(filePath).data.publicUrl;
      const safePublicUrl = sanitizeExternalUrl(publicUrl);
      if (!safePublicUrl) {
        throw new Error('Could not resolve uploaded avatar URL.');
      }

      // Immediately update preview and persist into profiles.avatar_url
      setAvatarUrl(safePublicUrl);
      const updated = await upsertProfile(user.id, {
        full_name: editFullName.trim() || profile?.full_name || user.name || null,
        channel_name: editChannelName.trim() || null,
        avatar_url: safePublicUrl,
      });
      onProfileUpdated(updated);
      setProfileSavedMsg(t.supabase.photoUploaded);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileError(null);
    setProfileSavedMsg(null);

    setProfileSaving(true);
    try {
      const updated = await upsertProfile(user.id, {
        full_name: editFullName.trim() || null,
        channel_name: editChannelName.trim() || null,
        avatar_url: avatarUrl,
      });
      onProfileUpdated(updated);
      setProfileSavedMsg(t.supabase.profileSaved);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const safeAvatarPreview = sanitizeExternalUrl(avatarUrl || profile?.avatar_url);
  const fallbackInitial = getFallbackInitial(
    editFullName || profile?.full_name || user?.name,
    user?.email,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">{t.auth.modalTitle}</h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.auth.modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-4 flex items-center gap-3.5">
              {safeAvatarPreview ? (
                <img
                  src={safeAvatarPreview}
                  alt={editFullName || user.name}
                  className="h-11 w-11 rounded-full object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="h-11 w-11 rounded-full bg-rose-600/20 border border-rose-500/40 flex items-center justify-center text-sm font-bold text-rose-300 shrink-0">
                  {fallbackInitial}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs text-slate-400">{t.auth.signedInAs}</p>
                <p className="text-sm font-semibold text-white truncate">
                  {profile?.full_name || user.name}
                </p>
                <p className="text-xs text-slate-400 truncate">{user.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{t.auth.syncNote}</span>
            </div>

            {/* Supabase Profile Form */}
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 pt-4 border-t border-slate-800"
            >
              <p className="text-xs font-semibold text-slate-200">{t.supabase.profileHeading}</p>

              {/* Direct Device Avatar Upload */}
              <div>
                <span className="block text-xs font-medium text-slate-400 mb-2">
                  {t.supabase.profilePhotoLabel}
                </span>
                <div className="flex items-center gap-4">
                  {safeAvatarPreview ? (
                    <img
                      src={safeAvatarPreview}
                      alt={editFullName || user.name}
                      className="h-14 w-14 rounded-full object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="h-14 w-14 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-lg font-bold text-slate-200 shrink-0"
                    >
                      {fallbackInitial}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                      aria-label={t.supabase.uploadPhotoBtn}
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-slate-600 hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {uploadingAvatar ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400 shrink-0" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                      )}
                      <span>
                        {uploadingAvatar
                          ? t.supabase.uploadingPhoto
                          : t.supabase.uploadPhotoBtn}
                      </span>
                    </button>
                    <p className="text-[11px] text-slate-500">{t.supabase.photoHint}</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t.auth.nameLabel}
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t.supabase.channelNameLabel}
                </label>
                <input
                  type="text"
                  value={editChannelName}
                  onChange={(e) => setEditChannelName(e.target.value)}
                  placeholder={t.supabase.channelNamePlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              {profileSavedMsg && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{profileSavedMsg}</span>
                </div>
              )}

              {profileError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{profileError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={profileSaving || uploadingAvatar}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
              >
                {profileSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{profileSaving ? t.common.saving : t.supabase.saveProfileBtn}</span>
              </button>
            </form>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {t.common.close}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
                className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.common.signOut}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0B0F17] p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.auth.loginTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.auth.registerTab}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.auth.nameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      placeholder={lang === 'bn' ? 'আপনার পূর্ণ নাম লিখুন' : 'Enter your full name'}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t.supabase.channelNameLabel}
                    </label>
                    <input
                      type="text"
                      value={channelName}
                      onChange={(e) => setChannelName(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                      placeholder={t.supabase.channelNamePlaceholder}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.auth.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  placeholder="creator@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.auth.passwordLabel}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none"
                  placeholder="••••••••"
                />
              </div>

              {infoMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-start gap-2 text-xs text-slate-400 pt-1">
                <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{t.auth.guestNote}</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {loading
                    ? t.common.saving
                    : mode === 'register'
                      ? t.auth.registerBtn
                      : t.auth.loginBtn}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
