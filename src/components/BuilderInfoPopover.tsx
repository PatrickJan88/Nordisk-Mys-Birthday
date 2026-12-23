import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { DeveloperCard } from './ui/developer-card';

interface BuilderProfile {
  role: string;
  name: string;
  organization: string;
  email: string;
  statusText: string;
  available: boolean;
  bannerText: string;
}

const STORAGE_KEY = 'nordic-eve-builder-profile';

const DEFAULT_PROFILE: BuilderProfile = {
  role: 'AI Builder',
  name: 'Pofei Patrick',
  organization: '',
  email: 'ranpofei@gmail.com',
  statusText: 'Code with Love',
  available: true,
  bannerText: 'Espresso brain. Decaf face.',
};

function loadProfile(): BuilderProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<BuilderProfile>;
    const savedRole = typeof parsed.role === 'string' ? parsed.role.trim() : '';
    const savedName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    const savedStatus = typeof parsed.statusText === 'string' ? parsed.statusText.trim() : '';
    const savedBanner = typeof parsed.bannerText === 'string' ? parsed.bannerText.trim() : '';
    return {
      role: savedRole && savedRole !== 'Developer' ? savedRole : DEFAULT_PROFILE.role,
      name: savedName && savedName !== 'ranpofei' ? savedName : DEFAULT_PROFILE.name,
      organization: typeof parsed.organization === 'string' ? parsed.organization : '',
      email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email : DEFAULT_PROFILE.email,
      statusText:
        savedStatus && savedStatus !== 'Available for Work'
          ? savedStatus
          : DEFAULT_PROFILE.statusText,
      available: typeof parsed.available === 'boolean' ? parsed.available : DEFAULT_PROFILE.available,
      bannerText:
        savedBanner && savedBanner !== 'Currently High On Creativity'
          ? savedBanner
          : DEFAULT_PROFILE.bannerText,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

interface BuilderInfoPopoverProps {
  visible: boolean;
  onClose: () => void;
}

export function BuilderInfoPopover({ visible, onClose }: BuilderInfoPopoverProps) {
  const prefersReducedMotion = useReducedMotion();
  const [profile, setProfile] = useState<BuilderProfile>(loadProfile);

  useEffect(() => {
    if (visible) setProfile(loadProfile());
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Click-outside dismissal scrim */}
          <div
            aria-hidden="true"
            className="fixed inset-0 z-30"
            onClick={onClose}
          />

          <motion.div
            role="dialog"
            aria-label="Builder information"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[96px] left-1/2 z-40 w-[356px] max-w-[92vw] -translate-x-1/2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <DeveloperCard
              role={profile.role}
              name={profile.name}
              organization={profile.organization.trim() || undefined}
              email={profile.email}
              avatarUrl="/assets/aistudio/PHOTO-2026-12-22-14-47-03_fd34f60c.jpg"
              hoverAvatarUrl="/assets/aistudio/PHOTO-2026-12-23-07-45-21_25091cbd.jpg"
              avatarAlt={`${profile.name} avatar`}
              hireLabel="Say Hi"
              hireHref="https://pofeiportfolio.vercel.app/"
              statusText={profile.statusText}
              available={profile.available}
              bannerText={profile.bannerText}
              liveClock
              theme="dark"
            />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
