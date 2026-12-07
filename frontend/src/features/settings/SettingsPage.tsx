/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings as SettingsIcon,
  Database,
  RefreshCw,
  Shield,
  Layers,
  Clock,
  Save,
  CalendarCheck,
  Zap,
  Building2,
  ArrowRight,
  Plus,
  CheckCircle2,
  Users2,
  Award,
  Palette,
  Sparkles,
  Keyboard,
  Command,
  Monitor,
  Type,
  Gauge,
  Sliders,
  Bell,
  Volume2,
  Download,
  UploadCloud,
  Apple,
  HardDrive,
  Trash2,
  ExternalLink,
  FileCode,
  Laptop,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Server,
  Check,
  MapPin,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { useUIStore, DensityMode, ThemePreset, AccentColor, FontFamily } from '@/stores/uiStore';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { AppleLogo, WindowsLogo } from '@/components/icons/PlatformIcons';
import {
  R2Config,
  R2ObjectItem,
  getStoredR2Config,
  saveR2Config,
  testR2Connection,
  uploadToR2,
  listR2Objects,
  deleteFromR2,
} from '@/lib/cloudflareR2';
import { formatDate, isSaturdayOffDay, cn, toDateKey } from '@/lib/utils';
import { DesktopPlatform } from '@/types';
import {
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  sendNativeNotification,
} from '@/lib/desktopNotification';

import {
  detectClientPlatform,
  isWebPushSupported,
  getActivePushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/webPush';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import { isSupabaseConfigured } from '@/lib/supabase';


type SettingsTab =
  | 'attendance'
  | 'notifications'
  | 'releases'
  | 'saturdays'
  | 'density'
  | 'appearance'
  | 'shortcuts'
  | 'database'
  | 'organization';

export function SettingsPage() {
  const navigate = useNavigate();
  const { currentUser, activeRole, organization, isPlatformAdmin, updateOrganization } = useAuthStore();
  const {
    resetToDefaultData,
    attendancePolicy,
    updateAttendancePolicy,
    toggleWorkingSaturdayOverride,
    departments,
    designations,
    profiles,
    appReleases,
    uploadAppRelease,
    registerAppReleaseUrl,
    deleteAppRelease,
    fetchAppReleases,
  } = useDataStore();

  // Desktop Release Upload State
  const [uploadMode, setUploadMode] = React.useState<'r2_direct' | 'url' | 'file'>('r2_direct');
  const [uploadPlatform, setUploadPlatform] = React.useState<DesktopPlatform>('windows');
  const [uploadVersion, setUploadVersion] = React.useState('2.0.0');
  const [uploadFile, setUploadFile] = React.useState<File | null>(null);
  const [uploadDirectUrl, setUploadDirectUrl] = React.useState('');
  const [uploadNotes, setUploadNotes] = React.useState('');
  const [isUploadingRelease, setIsUploadingRelease] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<{ loaded: number; total: number; percentage: number } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Cloudflare R2 Configuration & State
  const [r2Config, setR2Config] = React.useState<R2Config>(getStoredR2Config());
  const [showR2Config, setShowR2Config] = React.useState(!getStoredR2Config().accountId);
  const [showSecretKey, setShowSecretKey] = React.useState(false);
  const [isTestingR2, setIsTestingR2] = React.useState(false);
  const [r2Connected, setR2Connected] = React.useState(false);
  const [r2Objects, setR2Objects] = React.useState<R2ObjectItem[]>([]);
  const [isLoadingR2Objects, setIsLoadingR2Objects] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  const fetchR2ObjectsList = React.useCallback(async () => {
    if (!r2Config.accountId || !r2Config.accessKeyId || !r2Config.secretAccessKey) return;
    setIsLoadingR2Objects(true);
    const result = await listR2Objects(r2Config);
    if (result.success && result.objects) {
      setR2Objects(result.objects);
    }
    setIsLoadingR2Objects(false);
  }, [r2Config]);

  React.useEffect(() => {
    fetchAppReleases();
    if (r2Config.accountId && r2Config.accessKeyId && r2Config.secretAccessKey) {
      fetchR2ObjectsList();
    }
  }, [fetchAppReleases, fetchR2ObjectsList, r2Config.accountId, r2Config.accessKeyId, r2Config.secretAccessKey]);
  const {
    densityMode,
    setDensityMode,
    themePreset,
    setThemePreset,
    accentColor,
    setAccentColor,
    fontFamily,
    setFontFamily,
    reducedMotion,
    setReducedMotion,
    setShortcutsModalOpen,
    setTaskModalOpen,
    setLeaveModalOpen,
    setStandupModalOpen,
    setPunchModalOpen,
    toggleSidebar,
  } = useUIStore();

  const [activeTab, setActiveTab] = React.useState<SettingsTab>('attendance');

  const isSuperAdminOrAdmin =
    activeRole === 'super_admin' ||
    activeRole === 'admin' ||
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'admin';
  const isOrgOwner = activeRole === 'super_admin' || currentUser?.role === 'super_admin';
  // Desktop installers are shared by every organisation, so only the WorkNex
  // platform owner may publish them. In demo mode any admin can try it out.
  const canManageReleases = isSupabaseConfigured ? isPlatformAdmin : isSuperAdminOrAdmin;

  // Workspace (organisation) settings
  const [wsName, setWsName] = React.useState(organization?.name ?? '');
  const [wsTimezone, setWsTimezone] = React.useState(organization?.timezone ?? 'UTC');
  const [savingWorkspace, setSavingWorkspace] = React.useState(false);
  React.useEffect(() => {
    setWsName(organization?.name ?? '');
    setWsTimezone(organization?.timezone ?? 'UTC');
  }, [organization?.name, organization?.timezone]);
  const timezoneOptions = React.useMemo(() => {
    let zones: string[] = [];
    try {
      zones = (Intl as any).supportedValuesOf?.('timeZone') ?? [];
    } catch {
      zones = [];
    }
    if (!zones.length) zones = ['UTC', 'Asia/Kolkata', 'Europe/London', 'America/New_York', 'America/Los_Angeles'];
    const current = organization?.timezone;
    return current && !zones.includes(current) ? [current, ...zones] : zones;
  }, [organization?.timezone]);
  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWorkspace(true);
    const result = await updateOrganization({ name: wsName, timezone: wsTimezone });
    setSavingWorkspace(false);
    if (result.success) toast.success('Workspace settings saved');
    else toast.error(result.error || 'Could not save workspace settings');
  };

  // Form State for Attendance Policy
  const [officeStartTime, setOfficeStartTime] = React.useState(attendancePolicy.office_start_time || '09:30');
  const [maxPunchInTime, setMaxPunchInTime] = React.useState(attendancePolicy.max_punch_in_time || '10:30');
  const [officeEndTime, setOfficeEndTime] = React.useState(attendancePolicy.office_end_time || '18:30');
  const [maxPunchOutTime, setMaxPunchOutTime] = React.useState(attendancePolicy.max_punch_out_time || '21:00');
  const [standardHours, setStandardHours] = React.useState(String(attendancePolicy.standard_hours || 8.0));
  const [allowOvertime, setAllowOvertime] = React.useState(attendancePolicy.allow_overtime ?? true);
  const [strictEnforcement, setStrictEnforcement] = React.useState(attendancePolicy.strict_enforcement ?? false);
  const [saturdayOffRule, setSaturdayOffRule] = React.useState<any>(attendancePolicy.saturday_off_rule || '3rd_4th');
  const [enableLocationTracking, setEnableLocationTracking] = React.useState(attendancePolicy.enable_location_tracking ?? true);
  const [requirePunchInLocation, setRequirePunchInLocation] = React.useState(attendancePolicy.require_punch_in_location ?? false);
  const [requirePunchOutLocation, setRequirePunchOutLocation] = React.useState(attendancePolicy.require_punch_out_location ?? false);
  const [allowManualLocationOverride, setAllowManualLocationOverride] = React.useState(attendancePolicy.allow_manual_location_override ?? true);

  React.useEffect(() => {
    setOfficeStartTime(attendancePolicy.office_start_time || '09:30');
    setMaxPunchInTime(attendancePolicy.max_punch_in_time || '10:30');
    setOfficeEndTime(attendancePolicy.office_end_time || '18:30');
    setMaxPunchOutTime(attendancePolicy.max_punch_out_time || '21:00');
    setStandardHours(String(attendancePolicy.standard_hours || 8.0));
    setAllowOvertime(attendancePolicy.allow_overtime ?? true);
    setStrictEnforcement(attendancePolicy.strict_enforcement ?? false);
    setSaturdayOffRule(attendancePolicy.saturday_off_rule || '3rd_4th');
    setEnableLocationTracking(attendancePolicy.enable_location_tracking ?? true);
    setRequirePunchInLocation(attendancePolicy.require_punch_in_location ?? false);
    setRequirePunchOutLocation(attendancePolicy.require_punch_out_location ?? false);
    setAllowManualLocationOverride(attendancePolicy.allow_manual_location_override ?? true);
  }, [attendancePolicy]);

  // PWA & Web Push State
  const { isInstallable, isInstalled, installApp } = usePWAInstall();
  const [isPushSubscribed, setIsPushSubscribed] = React.useState(false);
  const [isSubscribing, setIsSubscribing] = React.useState(false);
  const [detectedPlatform, setDetectedPlatform] = React.useState<string>('windows');
  const [pushSupported, setPushSupported] = React.useState(true);


  React.useEffect(() => {
    setDetectedPlatform(detectClientPlatform());
    setPushSupported(isWebPushSupported());
    getActivePushSubscription().then((sub) => {
      setIsPushSubscribed(!!sub);
    });
  }, []);

  const handleToggleWebPush = async () => {
    if (!currentUser) {
      toast.error('Please sign in to register device push subscription.');
      return;
    }
    setIsSubscribing(true);
    try {
      if (isPushSubscribed) {
        const res = await unsubscribeFromPush();
        if (res.success) {
          setIsPushSubscribed(false);
          toast.success('Device unsubscribed from push notifications.');
        } else {
          toast.error(res.error || 'Failed to unsubscribe.');
        }
      } else {
        const res = await subscribeToPush(currentUser.id);
        if (res.success) {
          setIsPushSubscribed(true);
          toast.success('Device successfully enrolled in OS Desktop Web Push!');
        } else {
          toast.error(res.error || 'Failed to subscribe.');
        }
      }
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleSavePolicy = (e: React.FormEvent) => {

    e.preventDefault();
    updateAttendancePolicy({
      office_start_time: officeStartTime,
      max_punch_in_time: maxPunchInTime,
      office_end_time: officeEndTime,
      max_punch_out_time: maxPunchOutTime,
      standard_hours: parseFloat(standardHours) || 8.0,
      allow_overtime: allowOvertime,
      strict_enforcement: strictEnforcement,
      saturday_off_rule: saturdayOffRule,
      enable_location_tracking: enableLocationTracking,
      require_punch_in_location: requirePunchInLocation,
      require_punch_out_location: requirePunchOutLocation,
      allow_manual_location_override: allowManualLocationOverride,
    });
    toast.success('Attendance policies saved');
  };

  // Generate Saturdays for current month and next month
  const upcomingSaturdays = React.useMemo(() => {
    const list: { dateStr: string; dateObj: Date }[] = [];
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 2, 0);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 6) {
        list.push({
          dateStr: toDateKey(d),
          dateObj: new Date(d),
        });
      }
    }
    return list;
  }, []);

  const handleToggleSaturday = (dateStr: string) => {
    if (!isSuperAdminOrAdmin) {
      toast.error('Only Super Admin can modify Saturday working schedules');
      return;
    }
    toggleWorkingSaturdayOverride(dateStr);
    const isNowWorking = !attendancePolicy.working_saturdays_override?.includes(dateStr);
    toast.success(
      isNowWorking
        ? `Enabled ${formatDate(dateStr, 'dd MMM yyyy')} as an Urgent Working Saturday`
        : `Restored ${formatDate(dateStr, 'dd MMM yyyy')} to standard holiday status`
    );
  };

  const handleResetData = () => {
    toast.error('Resetting workspace seed state is permanently disabled in production.');
  };

  const handleTestAndSaveR2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsTestingR2(true);
    const result = await testR2Connection(r2Config);
    setIsTestingR2(false);
    if (result.success) {
      saveR2Config(r2Config);
      setR2Connected(true);
      toast.success('Successfully connected to Cloudflare R2 bucket & saved credentials!');
      fetchR2ObjectsList();
    } else {
      setR2Connected(false);
      toast.error(result.error || 'Failed to connect to Cloudflare R2 bucket.');
    }
  };

  const handleCopyR2Url = (url: string, key: string) => {
    navigator.clipboard.writeText(url);
    setCopiedKey(key);
    toast.success('Copied download URL to clipboard!');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleDeleteR2Object = async (key: string) => {
    if (!confirm(`Are you sure you want to delete "${key}" from Cloudflare R2?`)) return;
    try {
      const result = await deleteFromR2(key, r2Config);
      if (result.success) {
        toast.success(`Deleted ${key} from Cloudflare R2`);
        fetchR2ObjectsList();
      } else {
        toast.error(result.error || 'Failed to delete from R2');
      }
    } catch (e) {
      toast.error('Delete error');
    }
  };

  const handleSetR2ObjectAsActiveRelease = async (item: R2ObjectItem, platform: DesktopPlatform) => {
    try {
      const version = uploadVersion.trim() || '2.0.0';
      const cleanFileName = platform === 'macos' ? `WorkNex_${version}.dmg` : `WorkNex_Setup_${version}.exe`;
      const result = await registerAppReleaseUrl({
        platform,
        version,
        fileName: cleanFileName,
        fileUrl: item.url,
        fileSize: item.size,
        releaseNotes: `Cloudflare R2 deployment: ${item.key}`,
        uploadedBy: currentUser?.id,
      });

      if (result.success) {
        toast.success(`Published ${item.key} as active ${platform.toUpperCase()} release v${version}!`);
      } else {
        toast.error(result.error || 'Failed to link R2 object as active release.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to set release');
    }
  };

  const handleUploadReleaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadVersion.trim()) {
      toast.error('Please specify a version number (e.g. 2.0.0).');
      return;
    }

    if (uploadMode === 'r2_direct') {
      // Direct Cloudflare R2 Upload
      if (!uploadFile) {
        toast.error('Please select an installer binary (.exe, .dmg, or .zip) to upload.');
        return;
      }
      if (!r2Config.accountId || !r2Config.accessKeyId || !r2Config.secretAccessKey || !r2Config.bucketName) {
        toast.error('Please configure your Cloudflare R2 credentials first.');
        setShowR2Config(true);
        return;
      }

      try {
        setIsUploadingRelease(true);
        setUploadProgress({ loaded: 0, total: uploadFile.size, percentage: 0 });
        toast.info(`Uploading ${uploadFile.name} (${(uploadFile.size / (1024 * 1024)).toFixed(1)} MB) to Cloudflare R2...`);

        const cleanVersion = uploadVersion.trim();
        const cleanFileName = uploadPlatform === 'macos' ? `WorkNex_${cleanVersion}.dmg` : `WorkNex_Setup_${cleanVersion}.exe`;
        const r2Key = `${uploadPlatform}/${Date.now()}_${cleanFileName}`;

        const r2Result = await uploadToR2({
          file: uploadFile,
          key: r2Key,
          config: r2Config,
          onProgress: (p) => setUploadProgress(p),
        });

        if (!r2Result.success || !r2Result.url) {
          toast.error(r2Result.error || 'Failed to upload to Cloudflare R2.');
          return;
        }

        // Register in public.app_releases
        const regResult = await registerAppReleaseUrl({
          platform: uploadPlatform,
          version: cleanVersion,
          fileName: cleanFileName,
          fileUrl: r2Result.url,
          fileSize: uploadFile.size,
          releaseNotes: uploadNotes.trim() || `Cloudflare R2 Release v${cleanVersion}`,
          uploadedBy: currentUser?.id,
        });

        if (regResult.success) {
          toast.success(`Successfully uploaded to Cloudflare R2 and published ${uploadPlatform.toUpperCase()} installer v${cleanVersion}!`);
          setUploadFile(null);
          setUploadNotes('');
          if (fileInputRef.current) fileInputRef.current.value = '';
          fetchR2ObjectsList();
        } else {
          toast.error(regResult.error || 'Uploaded to Cloudflare R2 but failed to register release metadata.');
        }
      } catch (err: any) {
        toast.error(err?.message || 'Error during R2 upload');
      } finally {
        setIsUploadingRelease(false);
        setUploadProgress(null);
      }
    } else if (uploadMode === 'url') {
      // URL Mode
      if (!uploadDirectUrl.trim()) {
        toast.error('Please enter a valid direct download URL (e.g. Cloudflare / CDN link).');
        return;
      }

      try {
        setIsUploadingRelease(true);
        const result = await registerAppReleaseUrl({
          platform: uploadPlatform,
          version: uploadVersion.trim(),
          fileName: uploadPlatform === 'macos' ? `WorkNex_${uploadVersion.trim()}.dmg` : `WorkNex_Setup_${uploadVersion.trim()}.exe`,
          fileUrl: uploadDirectUrl.trim(),
          releaseNotes: uploadNotes.trim(),
          uploadedBy: currentUser?.id,
        });

        if (result.success) {
          toast.success(`Registered ${uploadPlatform.toUpperCase()} installer download URL v${uploadVersion.trim()}!`);
          setUploadDirectUrl('');
          setUploadNotes('');
        } else {
          toast.error(result.error || 'Failed to register download URL.');
        }
      } catch (err: any) {
        toast.error(err?.message || 'Error registering URL');
      } finally {
        setIsUploadingRelease(false);
      }
    } else {
      // Supabase Direct Upload (< 50MB)
      if (!uploadFile) {
        toast.error('Please select an installer binary (.exe, .dmg, or .zip) to upload.');
        return;
      }

      try {
        setIsUploadingRelease(true);
        toast.info(`Uploading ${uploadFile.name} to Supabase storage...`);

        const result = await uploadAppRelease({
          file: uploadFile,
          platform: uploadPlatform,
          version: uploadVersion.trim(),
          releaseNotes: uploadNotes.trim(),
          uploadedBy: currentUser?.id,
        });

        if (result.success) {
          toast.success(`Successfully published ${uploadPlatform.toUpperCase()} installer v${uploadVersion.trim()}!`);
          setUploadFile(null);
          setUploadNotes('');
          if (fileInputRef.current) fileInputRef.current.value = '';
        } else {
          toast.error(result.error || 'Failed to upload installer binary.');
        }
      } catch (err: any) {
        toast.error(err?.message || 'Error during upload');
      } finally {
        setIsUploadingRelease(false);
      }
    }
  };

  const handleDeleteRelease = async (platform: DesktopPlatform) => {
    if (!confirm(`Are you sure you want to remove the ${platform.toUpperCase()} installer release?`)) return;
    try {
      await deleteAppRelease(platform);
      toast.success(`Removed ${platform.toUpperCase()} installer release.`);
    } catch (e) {
      toast.error('Failed to remove release');
    }
  };

  const activeOverridesCount = attendancePolicy.working_saturdays_override?.length || 0;

  const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const modKey = isMac ? '⌘' : 'Win / Ctrl';

  return (
    <div className="space-y-3 max-w-5xl">
      {/* Desktop App Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line-strong pb-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center bg-blue-600/20 text-blue-400 border border-blue-500/30">
            <SettingsIcon className="h-3.5 w-3.5" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-tight font-mono uppercase">
              System Preferences
            </h1>
          </div>
        </div>

        {/* Access Status Pill */}
        <div className="flex items-center gap-1.5 text-[12px] font-mono">
          <span
            className={cn(
              'px-2 py-0.5 text-[11px] font-bold border uppercase flex items-center gap-1',
              isSuperAdminOrAdmin
                ? 'bg-blue-950/40 text-blue-400 border-blue-900/50'
                : 'bg-elevated text-slate-400 border-line-strong'
            )}
          >
            <Shield className="h-3 w-3" />
            <span>{activeRole === 'super_admin' ? 'Super Admin' : activeRole.toUpperCase()}</span>
          </span>
        </div>
      </div>

      {/* Desktop Application Square Tabs Strip */}
      <div className="flex items-center gap-1 overflow-x-auto p-1 bg-app rounded-lg border border-line-strong text-xs font-mono scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'attendance'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Clock className="h-3 w-3" />
          <span>Shifts & Timings</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'notifications'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Bell className="h-3 w-3 text-blue-400" />
          <span>Realtime & OS Alerts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('releases')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'releases'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Laptop className="h-3 w-3 text-sky-400" />
          <span>Desktop Apps & Installers</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('saturdays')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'saturdays'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <CalendarCheck className="h-3 w-3" />
          <span>Saturday Policy</span>
          {activeOverridesCount > 0 && (
            <span
              className={cn(
                'ml-1 text-[10px] font-mono px-1 py-0.2 border',
                activeTab === 'saturdays'
                  ? 'bg-white/20 text-white border-white/30'
                  : 'bg-purple-500/20 text-purple-300 border-purple-500/30'
              )}
            >
              {activeOverridesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('density')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'density'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Layers className="h-3 w-3" />
          <span>Display & Density</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('appearance')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'appearance'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Palette className="h-3 w-3" />
          <span>Themes & Styling</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('shortcuts')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'shortcuts'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Keyboard className="h-3 w-3" />
          <span>Shortcuts</span>
        </button>

        {isSuperAdminOrAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('database')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
              activeTab === 'database'
                ? 'tab-active'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
            )}
          >
            <Database className="h-3 w-3" />
            <span>Database & Cloud</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('organization')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border',
            activeTab === 'organization'
              ? 'tab-active'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          )}
        >
          <Building2 className="h-3 w-3" />
          <span>Organization</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SHIFTS & ATTENDANCE TIMINGS */}
      {/* ===================================================================== */}
      {activeTab === 'attendance' && (
        <form onSubmit={handleSavePolicy} className="space-y-3">
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Daily Shift Rules</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {/* Morning Shift */}
              <div className="p-3 bg-app rounded-lg border border-line space-y-2.5">
                <div className="flex items-center justify-between border-b border-line pb-1.5">
                  <span className="text-[12px] font-bold font-mono text-slate-200 uppercase flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 bg-emerald-400"></span>
                    Morning Punch-In
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">ENTRY</span>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                    Shift Start Time
                  </label>
                  <Input
                    type="time"
                    value={officeStartTime}
                    onChange={(e) => setOfficeStartTime(e.target.value)}
                    disabled={!isSuperAdminOrAdmin}
                    className="bg-elevated border-line-strong text-white font-mono text-xs h-7 rounded-md"
                    required
                  />
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Punches after this are flagged as Late.
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                    Grace Cutoff Limit
                  </label>
                  <Input
                    type="time"
                    value={maxPunchInTime}
                    onChange={(e) => setMaxPunchInTime(e.target.value)}
                    disabled={!isSuperAdminOrAdmin}
                    className="bg-elevated border-line-strong text-white font-mono text-xs h-7 rounded-md"
                    required
                  />
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Punches past this cutoff trigger breach penalty.
                  </span>
                </div>
              </div>

              {/* Evening Shift */}
              <div className="p-3 bg-app rounded-lg border border-line space-y-2.5">
                <div className="flex items-center justify-between border-b border-line pb-1.5">
                  <span className="text-[12px] font-bold font-mono text-slate-200 uppercase flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 bg-blue-400"></span>
                    Evening Punch-Out
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">EXIT</span>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                    Shift End Time
                  </label>
                  <Input
                    type="time"
                    value={officeEndTime}
                    onChange={(e) => setOfficeEndTime(e.target.value)}
                    disabled={!isSuperAdminOrAdmin}
                    className="bg-elevated border-line-strong text-white font-mono text-xs h-7 rounded-md"
                    required
                  />
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Standard closure for departure logs.
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                    Target Hours / Day
                  </label>
                  <Input
                    type="number"
                    step="0.5"
                    min="4"
                    max="14"
                    value={standardHours}
                    onChange={(e) => setStandardHours(e.target.value)}
                    disabled={!isSuperAdminOrAdmin}
                    className="bg-elevated border-line-strong text-white font-mono text-xs h-7 rounded-md"
                    required
                  />
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Hours required before overtime starts.
                  </span>
                </div>
              </div>
            </div>

            {/* Overtime and Strict Enforcement Rules */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              <div className="flex items-center justify-between p-2.5 bg-app rounded-lg border border-line">
                <div>
                  <span className="text-xs font-semibold text-slate-200 block">Overtime Calculation</span>
                  <span className="text-[11px] text-slate-500">Auto calculate hours past target.</span>
                </div>
                <button
                  type="button"
                  onClick={() => isSuperAdminOrAdmin && setAllowOvertime(!allowOvertime)}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                    allowOvertime
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-elevated text-slate-400 border-line-strong'
                  )}
                >
                  {allowOvertime ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-app rounded-lg border border-line">
                <div>
                  <span className="text-xs font-semibold text-slate-200 block">Cutoff Breach Rule</span>
                  <span className="text-[11px] text-slate-500">Action when punched after grace limit.</span>
                </div>
                <button
                  type="button"
                  onClick={() => isSuperAdminOrAdmin && setStrictEnforcement(!strictEnforcement)}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                    strictEnforcement
                      ? 'bg-rose-600 text-white border-rose-500'
                      : 'bg-elevated text-slate-400 border-line-strong'
                  )}
                >
                  {strictEnforcement ? 'STRICT (ABSENT)' : 'HALF-DAY'}
                </button>
              </div>
            </div>

            {/* Location & Geolocation Tracking Rules */}
            <div className="p-3 bg-app rounded-lg border border-line space-y-3">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-[12px] font-bold font-mono text-slate-200 uppercase">
                    Location & Geolocation Tracking Rules
                  </span>
                </div>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                  GPS TELEMETRY
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* 1. Master Geolocation Service */}
                <div className="flex items-center justify-between p-2.5 bg-surface rounded-lg border border-line-strong">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">Geolocation Service</span>
                    <span className="text-[11px] text-slate-500">Auto-detect GPS coords and reverse geocode.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => isSuperAdminOrAdmin && setEnableLocationTracking(!enableLocationTracking)}
                    className={cn(
                      'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                      enableLocationTracking
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-elevated text-slate-400 border-line-strong'
                    )}
                  >
                    {enableLocationTracking ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>

                {/* 2. Require Location on Clock In / Login */}
                <div className="flex items-center justify-between p-2.5 bg-surface rounded-lg border border-line-strong">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">Require on Clock In (Login)</span>
                    <span className="text-[11px] text-slate-500">Show GPS capture & mandate location on punch in.</span>
                  </div>
                  <button
                    type="button"
                    disabled={!enableLocationTracking}
                    onClick={() => isSuperAdminOrAdmin && setRequirePunchInLocation(!requirePunchInLocation)}
                    className={cn(
                      'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                      !enableLocationTracking
                        ? 'opacity-40 cursor-not-allowed bg-elevated text-slate-500 border-line-strong'
                        : requirePunchInLocation
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-elevated text-slate-400 border-line-strong'
                    )}
                  >
                    {requirePunchInLocation ? 'REQUIRED' : 'OPTIONAL (OFF)'}
                  </button>
                </div>

                {/* 3. Require Location on Clock Out / Logout */}
                <div className="flex items-center justify-between p-2.5 bg-surface rounded-lg border border-line-strong">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">Require on Clock Out (Logout)</span>
                    <span className="text-[11px] text-slate-500">Show GPS capture & mandate location on punch out.</span>
                  </div>
                  <button
                    type="button"
                    disabled={!enableLocationTracking}
                    onClick={() => isSuperAdminOrAdmin && setRequirePunchOutLocation(!requirePunchOutLocation)}
                    className={cn(
                      'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                      !enableLocationTracking
                        ? 'opacity-40 cursor-not-allowed bg-elevated text-slate-500 border-line-strong'
                        : requirePunchOutLocation
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-elevated text-slate-400 border-line-strong'
                    )}
                  >
                    {requirePunchOutLocation ? 'REQUIRED' : 'OPTIONAL (OFF)'}
                  </button>
                </div>

                {/* 4. Allow Manual / Desktop Fallback */}
                <div className="flex items-center justify-between p-2.5 bg-surface rounded-lg border border-line-strong">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">Desktop / Fallback Override</span>
                    <span className="text-[11px] text-slate-500">Allow fallback if GPS is denied or unavailable.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => isSuperAdminOrAdmin && setAllowManualLocationOverride(!allowManualLocationOverride)}
                    className={cn(
                      'px-2.5 py-1 text-[11px] font-mono font-bold border transition-all',
                      allowManualLocationOverride
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-rose-600 text-white border-rose-500'
                    )}
                  >
                    {allowManualLocationOverride ? 'ALLOWED' : 'STRICT GPS'}
                  </button>
                </div>
              </div>
            </div>

            {isSuperAdminOrAdmin && (
              <div className="pt-2 border-t border-line-strong flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs gap-1.5 h-7.5 px-4 rounded-md"
                >
                  <Save className="h-3 w-3" />
                  <span>Save Rules</span>
                </Button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* ===================================================================== */}
      {/* TAB: REALTIME & OS NOTIFICATION SETTINGS */}
      {/* ===================================================================== */}
      {activeTab === 'notifications' && (
        <div className="space-y-4">
          {/* 1. Native Desktop OS Notifications Station */}
          <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2.5">
              <div className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-blue-400" />
                <div>
                  <span className="text-xs font-bold font-mono uppercase text-white block">
                    Windows & macOS Desktop System Alerts
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Native OS banner notifications with sound cues for attendance, tickets, and sprints
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-lg border bg-elevated text-slate-300 border-line-strong uppercase">
                  OS: {detectedPlatform.toUpperCase()}
                </span>
                <span
                  className={cn(
                    'text-[11px] font-mono px-2 py-0.5 border font-semibold',
                    getDesktopNotificationPermission() === 'granted'
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      : getDesktopNotificationPermission() === 'denied'
                      ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  )}
                >
                  STATUS: {getDesktopNotificationPermission().toUpperCase()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-3 bg-app rounded-lg border border-line space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Browser Permission</span>
                  <Volume2 className="h-3.5 w-3.5 text-blue-400" />
                </div>
                <p className="text-[12px] text-slate-400 leading-relaxed">
                  Allows WorkNex to send real-time alerts to the Windows Action Center or macOS Notification Center even when your browser tab is minimized.
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={async () => {
                      const res = await requestDesktopNotificationPermission();
                      if (res === 'granted') toast.success('OS Desktop notifications granted!');
                      else toast.error(`Permission: ${res}`);
                    }}
                    className="h-7 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium px-3 rounded-md"
                  >
                    Request / Check Permission
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await sendNativeNotification('🔔 WorkNex Desktop Alert', {
                        body: 'Testing Windows Action Center & macOS banner delivery.',
                        onClickUrl: '/settings',
                        requireInteraction: true,
                      });
                      if (res) {
                        toast.success('Test notification dispatched to Windows Action Center!');
                      } else {
                        toast.error('Notification blocked. Please allow notifications in browser/OS settings.');
                      }
                    }}
                    className="h-7 text-xs border-line-strong bg-elevated hover:bg-line text-slate-300 font-mono"
                  >
                    Send Test Notification
                  </Button>
                </div>
              </div>


              <div className="p-3 bg-app rounded-lg border border-line space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Audio Chime Synthesis</span>
                  <Zap className="h-3.5 w-3.5 text-yellow-400" />
                </div>
                <p className="text-[12px] text-slate-400 leading-relaxed">
                  Integrated dual-tone harmonic chime synthesised via Web Audio API. Provides audio feedback on punches and task assignments.
                </p>
                <div className="pt-1">
                  <span className="text-[11px] text-emerald-400 font-mono bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20">
                    Active • Web Audio Enabled
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. W3C Web Push & Service Worker Background Delivery */}
          <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2.5">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-emerald-400" />
                <div>
                  <span className="text-xs font-bold font-mono uppercase text-white block">
                    W3C Web Push & Service Worker Subscription
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Direct background push delivery via VAPID keys to FCM (Windows) & APNs (macOS Safari 16+)
                  </span>
                </div>
              </div>
              <span
                className={cn(
                  'text-[11px] font-mono px-2 py-0.5 border font-semibold',
                  isPushSubscribed
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                )}
              >
                {isPushSubscribed ? 'ENROLLED & ACTIVE' : 'NOT SUBSCRIBED'}
              </span>
            </div>

            <div className="p-3 bg-app rounded-lg border border-line space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-200 block">
                    Background Push Subscription Token
                  </span>
                  <span className="text-[12px] text-slate-400">
                    Registers this {detectedPlatform.toUpperCase()} device into the Supabase <code className="text-blue-400 font-mono">push_subscriptions</code> table for instant background delivery.
                  </span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={isSubscribing || !pushSupported}
                  onClick={handleToggleWebPush}
                  className={cn(
                    'h-7 text-xs font-mono font-medium px-4 rounded-md transition-all',
                    isPushSubscribed
                      ? 'bg-rose-900/60 hover:bg-rose-900 text-rose-200 border border-rose-700/50'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  )}
                >
                  {isSubscribing
                    ? 'Processing...'
                    : isPushSubscribed
                    ? 'Unsubscribe Device'
                    : `Subscribe This ${detectedPlatform === 'macos' ? 'Mac' : 'Windows'} Device`}
                </Button>
              </div>

              <div className="pt-2 border-t border-line flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-emerald-400 rounded-full"></span>
                  Service Worker: <strong className="text-slate-200">/sw.js (Ready)</strong>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  Protocol: <strong className="text-slate-200">W3C Push API / RFC 8291</strong>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  Encryption: <strong className="text-slate-200">ECDH (P-256 + VAPID)</strong>
                </span>
              </div>
            </div>
          </div>

          {/* 3. Progressive Web App (PWA) Desktop Client Station */}
          <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">

            <div className="flex items-center justify-between border-b border-line-strong pb-2.5">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-blue-400" />
                <div>
                  <span className="text-xs font-bold font-mono uppercase text-white block">
                    Progressive Web App (PWA) Desktop Client
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Install WorkNex as a native standalone desktop app on Windows 10/11 or macOS Dock
                  </span>
                </div>
              </div>
              <span
                className={cn(
                  'text-[11px] font-mono px-2 py-0.5 border font-semibold',
                  isInstalled
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : isInstallable
                    ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                )}
              >
                {isInstalled ? 'INSTALLED (STANDALONE)' : isInstallable ? 'READY TO INSTALL' : 'BROWSER MODE'}
              </span>
            </div>

            <div className="p-3 bg-app rounded-lg border border-line space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-slate-200 block">
                    Native Desktop Experience & Offline Caching
                  </span>
                  <p className="text-[12px] text-slate-400 leading-normal">
                    Running as an installed PWA provides native window controls, dedicated dock/taskbar icons, instant offline cache fallback, and system startup integration.
                  </p>
                </div>

                {isInstallable && !isInstalled && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={installApp}
                    className="h-7 text-xs font-mono font-medium px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-md whitespace-nowrap"
                  >
                    Install WorkNex App
                  </Button>
                )}
              </div>

              <div className="pt-2 border-t border-line flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-emerald-400 rounded-full"></span>
                  Manifest: <strong className="text-slate-200">/manifest.json</strong>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  Display: <strong className="text-slate-200">Standalone Window</strong>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  Offline Fallback: <strong className="text-slate-200">Enabled (Cache-First)</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

      )}



      {/* ===================================================================== */}
      {/* TAB 2: SATURDAY POLICY & OVERRIDES */}
      {/* ===================================================================== */}
      {activeTab === 'saturdays' && (
        <div className="space-y-3">
          {/* Saturday Rule Selector */}
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <CalendarCheck className="h-3.5 w-3.5 text-purple-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Default Saturday Rule</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-lg border border-purple-500/20 bg-purple-500/10 text-purple-300">
                RECURRING
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-300">Company cadence for off-Saturdays:</span>
              <select
                value={saturdayOffRule}
                onChange={(e) => {
                  const val = e.target.value;
                  setSaturdayOffRule(val);
                  updateAttendancePolicy({ saturday_off_rule: val as any });
                  toast.success('Updated Saturday policy');
                }}
                disabled={!isSuperAdminOrAdmin}
                className="h-7 border border-line-strong bg-elevated px-2 text-xs font-mono text-white focus:border-purple-500 focus:outline-none rounded-md"
              >
                <option value="3rd_4th">3rd & 4th Saturdays OFF (Default)</option>
                <option value="2nd_4th">2nd & 4th Saturdays OFF</option>
                <option value="all">All Saturdays OFF (5-Day Workweek)</option>
                <option value="none">All Saturdays Working (6-Day Workweek)</option>
              </select>
            </div>
          </div>

          {/* Urgent Overrides Calendar Station */}
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-yellow-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Urgent Work Overrides</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.2 rounded-lg border border-purple-500/25 bg-purple-500/15 text-purple-300 font-bold">
                {activeOverridesCount} ACTIVE
              </span>
            </div>

            <div className="divide-y divide-line border border-line-strong bg-app">
              {upcomingSaturdays.map((sat) => {
                const statusInfo = isSaturdayOffDay(sat.dateObj, attendancePolicy);
                const isOverride = statusInfo.isOverrideWorking;

                return (
                  <div
                    key={sat.dateStr}
                    className={cn(
                      'flex items-center justify-between p-2.5 text-xs transition-colors',
                      isOverride ? 'bg-purple-950/25' : 'hover:bg-elevated'
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold font-mono text-white text-[12px]">
                          {formatDate(sat.dateObj, 'dd MMM yyyy')}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          ({statusInfo.label.split('(')[0].trim()})
                        </span>
                      </div>
                      <div>
                        <span
                          className={cn(
                            'text-[10px] font-mono px-1 py-0.2 border uppercase inline-block',
                            isOverride
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-bold'
                              : statusInfo.isOff
                              ? 'bg-slate-800 text-slate-400 border-slate-700'
                              : 'bg-emerald-950/40 text-emerald-400 border-emerald-900/50'
                          )}
                        >
                          {isOverride
                            ? 'MANDATORY WORKDAY'
                            : statusInfo.isOff
                            ? 'OFFICIAL OFF'
                            : 'STANDARD WORKDAY'}
                        </span>
                      </div>
                    </div>

                    {isSuperAdminOrAdmin && (
                      <button
                        type="button"
                        onClick={() => handleToggleSaturday(sat.dateStr)}
                        className={cn(
                          'h-6.5 px-2.5 text-[11px] font-mono font-medium border transition-all flex items-center gap-1',
                          isOverride
                            ? 'bg-purple-600 hover:bg-purple-500 text-white border-purple-500'
                            : statusInfo.isOff
                            ? 'bg-elevated hover:bg-purple-950/50 hover:text-purple-300 text-slate-300 border-line-strong'
                            : 'bg-elevated text-slate-600 border-line-strong opacity-50 cursor-not-allowed'
                        )}
                        disabled={!statusInfo.isOff && !isOverride}
                      >
                        {isOverride ? (
                          <>
                            <Zap className="h-2.5 w-2.5 text-yellow-300" />
                            <span>Revert</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-2.5 w-2.5" />
                            <span>Enable</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: DISPLAY & DENSITY */}
      {/* ===================================================================== */}
      {activeTab === 'density' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Display Layout Density</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-lg border border-blue-500/20 bg-blue-500/10 text-blue-400">
                ACTIVE: {densityMode.toUpperCase()}
              </span>
            </div>

            <p className="text-xs text-slate-400 font-sans">
              Choose your preferred interface density. Density adjusts table row heights, grid gaps, padding, and information compactness across all workspaces.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              {/* Comfortable Mode Card */}
              <div
                onClick={() => {
                  setDensityMode('comfortable');
                  toast.success('Switched to Comfortable spacing');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2',
                  densityMode === 'comfortable'
                    ? 'accent-border bg-white/5 shadow-md'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Comfortable</span>
                  {densityMode === 'comfortable' && <CheckCircle2 className="h-3.5 w-3.5 accent-text" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Spacious desktop margins, standard row heights, and generous card padding.
                </p>
                <div className="pt-2 border-t border-line-strong space-y-1.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between p-1.5 bg-elevated rounded-lg border border-line-strong">
                    <span className="text-slate-300">Standard Row</span>
                    <span className="text-emerald-400 font-bold">38px</span>
                  </div>
                  <div className="h-2 bg-blue-500/20 w-full"></div>
                </div>
              </div>

              {/* Compact Mode Card */}
              <div
                onClick={() => {
                  setDensityMode('compact');
                  toast.success('Switched to Compact high-density');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2',
                  densityMode === 'compact'
                    ? 'accent-border bg-white/5 shadow-md'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Compact High-Density</span>
                  {densityMode === 'compact' && <CheckCircle2 className="h-3.5 w-3.5 accent-text" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Condensed table row heights, tight grid gaps, and maximum data per viewport.
                </p>
                <div className="pt-2 border-t border-line-strong space-y-1 font-mono text-[10px]">
                  <div className="flex items-center justify-between p-1 bg-elevated rounded-lg border border-line-strong">
                    <span className="text-slate-300">Compact Row</span>
                    <span className="text-blue-400 font-bold">28px</span>
                  </div>
                  <div className="h-1.5 bg-blue-500/20 w-full"></div>
                </div>
              </div>

              {/* Ultra Compact Card */}
              <div
                onClick={() => {
                  setDensityMode('ultra');
                  toast.success('Switched to Ultra-Compact CLI mode');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2',
                  densityMode === 'ultra'
                    ? 'accent-border bg-white/5 shadow-md'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Ultra-Compact CLI</span>
                  {densityMode === 'ultra' && <CheckCircle2 className="h-3.5 w-3.5 accent-text" />}
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Maximum screen efficiency with micro padding and developer monospace styling.
                </p>
                <div className="pt-2 border-t border-line-strong space-y-0.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between px-1 py-0.5 bg-elevated rounded-lg border border-line-strong">
                    <span className="text-slate-300">Ultra Row</span>
                    <span className="text-purple-400 font-bold">22px</span>
                  </div>
                  <div className="h-1 bg-purple-500/20 w-full"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: THEMES & VISUAL STYLING */}
      {/* ===================================================================== */}
      {activeTab === 'appearance' && (
        <div className="space-y-3">
          {/* 1. Theme Presets */}
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Palette className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Desktop Theme Presets</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-lg border border-blue-500/20 bg-blue-500/10 text-blue-400">
                ACTIVE: {themePreset.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
              {/* Obsidian Theme */}
              <div
                onClick={() => {
                  setThemePreset('obsidian');
                  toast.success('Theme applied: Obsidian Dark');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2 relative overflow-hidden',
                  themePreset === 'obsidian'
                    ? 'accent-border bg-surface ring-1 ring-white/10'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Obsidian Dark</span>
                  {themePreset === 'obsidian' && <CheckCircle2 className="h-3 w-3 text-blue-400" />}
                </div>
                <div className="h-6 w-full bg-app rounded-lg border border-line-strong flex items-center px-1.5 gap-1">
                  <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                  <div className="h-1.5 w-8 bg-slate-700"></div>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">Default Charcoal</p>
              </div>

              {/* Midnight Navy Theme */}
              <div
                onClick={() => {
                  setThemePreset('midnight');
                  toast.success('Theme applied: Midnight Navy');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2 relative overflow-hidden',
                  themePreset === 'midnight'
                    ? 'border-cyan-500 bg-app ring-1 ring-cyan-500/50'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-300">Midnight Navy</span>
                  {themePreset === 'midnight' && <CheckCircle2 className="h-3 w-3 text-cyan-400" />}
                </div>
                <div className="h-6 w-full bg-app rounded-lg border border-line-strong flex items-center px-1.5 gap-1">
                  <div className="h-2 w-2 rounded-full bg-cyan-400"></div>
                  <div className="h-1.5 w-8 bg-cyan-950"></div>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">Deep Ocean Blue</p>
              </div>

              {/* Matrix Zinc Theme */}
              <div
                onClick={() => {
                  setThemePreset('matrix');
                  toast.success('Theme applied: Matrix Zinc');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2 relative overflow-hidden',
                  themePreset === 'matrix'
                    ? 'border-emerald-500 bg-app ring-1 ring-emerald-500/50'
                    : 'border-line-strong bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">Matrix Zinc</span>
                  {themePreset === 'matrix' && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                </div>
                <div className="h-6 w-full bg-app rounded-lg border border-line-strong flex items-center px-1.5 gap-1">
                  <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                  <div className="h-1.5 w-8 bg-emerald-950"></div>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">High Contrast Green</p>
              </div>

              {/* Deep Amethyst Theme */}
              <div
                onClick={() => {
                  setThemePreset('amethyst');
                  toast.success('Theme applied: Deep Amethyst');
                }}
                className={cn(
                  'p-3 border cursor-pointer transition-all space-y-2 relative overflow-hidden',
                  themePreset === 'amethyst'
                    ? 'border-purple-500 bg-app ring-1 ring-purple-500/50'
                    : 'border-line bg-app hover:border-line-strong'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-300">Deep Amethyst</span>
                  {themePreset === 'amethyst' && <CheckCircle2 className="h-3 w-3 text-purple-400" />}
                </div>
                <div className="h-6 w-full bg-app rounded-lg border border-line flex items-center px-1.5 gap-1">
                  <div className="h-2 w-2 rounded-full bg-purple-500"></div>
                  <div className="h-1.5 w-8 bg-purple-950"></div>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">Royal Violet</p>
              </div>
            </div>
          </div>

          {/* 2. Accent Color Palette */}
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Accent Color Palette</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-lg border border-blue-500/20 bg-blue-500/10 text-blue-400">
                ACTIVE: {accentColor.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-2 pt-1">
              {[
                { id: 'indigo', label: 'WorkNex Indigo', swatch: '#5b54f0' },
                { id: 'blue', label: 'Electric Blue', swatch: '#2f7cf6' },
                { id: 'emerald', label: 'Emerald Green', swatch: '#14b37d' },
                { id: 'violet', label: 'Royal Violet', swatch: '#8b5cf6' },
                { id: 'amber', label: 'Amber Gold', swatch: '#f59e0b' },
                { id: 'rose', label: 'Crimson Rose', swatch: '#f0466e' },
                { id: 'cyan', label: 'Cyber Cyan', swatch: '#0bb4d6' },
              ].map((accent) => (
                <button
                  key={accent.id}
                  type="button"
                  onClick={() => {
                    setAccentColor(accent.id as AccentColor);
                    toast.success(`Accent updated to ${accent.label}`);
                  }}
                  className={cn(
                    'p-2.5 border flex flex-col items-center gap-1.5 transition-all cursor-pointer',
                    accentColor === accent.id
                      ? 'border-white/40 bg-elevated ring-1 ring-white/20'
                      : 'border-line-strong bg-app hover:border-line-strong'
                  )}
                >
                  <div className="h-5 w-5 rounded-full border border-white/20" style={{ backgroundColor: accent.swatch }} />
                  <span className="text-[11px] font-mono text-slate-300 truncate w-full text-center">
                    {accent.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Typography & Motion Preferences */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Font Family */}
            <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-line-strong pb-2">
                <Type className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Interface Typography</span>
              </div>
              <div className="space-y-1.5 pt-1">
                {[
                  { id: 'sans', label: 'Inter Sans (Modern Desktop)', desc: 'Clean, legible UI typography' },
                  { id: 'mono', label: 'JetBrains Mono (Code/Terminal)', desc: 'Full monospace developer feel' },
                  { id: 'system', label: 'System Native Font', desc: 'OS default native rendering' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFontFamily(f.id as FontFamily);
                      toast.success(`Font set to ${f.label}`);
                    }}
                    className={cn(
                      'w-full p-2 border flex items-center justify-between text-left transition-all',
                      fontFamily === f.id
                        ? 'border-blue-500 bg-blue-950/20'
                        : 'border-line-strong bg-app hover:border-line-strong'
                    )}
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{f.label}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{f.desc}</div>
                    </div>
                    {fontFamily === f.id && <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Performance & Animation */}
            <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-line-strong pb-2">
                <Gauge className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Rendering & Performance</span>
              </div>
              <div className="pt-1 space-y-2">
                <div
                  onClick={() => {
                    setReducedMotion(!reducedMotion);
                    toast.success(
                      !reducedMotion ? 'Reduced motion enabled (Instant UI)' : 'Transitions restored'
                    );
                  }}
                  className={cn(
                    'p-3 border cursor-pointer flex items-center justify-between transition-all',
                    reducedMotion
                      ? 'border-emerald-500 bg-emerald-950/20'
                      : 'border-line-strong bg-app hover:border-line-strong'
                  )}
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-white">Instant Rendering (Reduced Motion)</div>
                    <div className="text-[11px] text-slate-400">
                      Disables animation delays for instant snappy clicks
                    </div>
                  </div>
                  <div
                    className={cn(
                      'px-2 py-0.5 text-[10px] font-mono font-bold border uppercase',
                      reducedMotion
                        ? 'bg-emerald-500 text-black border-emerald-400'
                        : 'bg-elevated text-slate-400 border-line-strong'
                    )}
                  >
                    {reducedMotion ? 'ENABLED' : 'DISABLED'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: KEYBOARD SHORTCUTS HUB */}
      {/* ===================================================================== */}
      {activeTab === 'shortcuts' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Keyboard className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Keyboard Shortcuts Directory</span>
              </div>
              <Button
                size="sm"
                onClick={() => setShortcutsModalOpen(true)}
                className="h-6.5 text-[11px] bg-blue-600 hover:bg-blue-500 text-white font-mono px-2.5 gap-1 rounded-md"
              >
                <span>Launch Quick Overlay</span>
                <kbd className="px-1 bg-white/20 text-white font-bold">?</kbd>
              </Button>
            </div>

            <p className="text-xs text-slate-400 font-sans">
              Work faster with global desktop keybindings. Hotkeys are available throughout the application (excluding inside text input fields).
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {/* Quick Actions */}
              <div className="p-3 bg-app rounded-lg border border-line-strong space-y-2">
                <div className="text-[11px] font-bold font-mono uppercase text-blue-400 border-b border-line pb-1">
                  Global Action Hotkeys
                </div>
                <div className="space-y-1.5 text-xs font-mono">
                  {[
                    { keys: [modKey, 'K'], label: 'Command Palette & Search', action: () => useUIStore.getState().setCommandPaletteOpen(true) },
                    { keys: ['?'], label: 'Shortcuts Cheat Sheet', action: () => setShortcutsModalOpen(true) },
                    { keys: [modKey, 'Shift', 'P'], label: 'Punch In / Clock Out', action: () => setPunchModalOpen(true) },
                    { keys: [modKey, 'Shift', 'T'], label: 'Create New Task', action: () => setTaskModalOpen(true) },
                    { keys: [modKey, 'Shift', 'L'], label: 'Apply for Leave', action: () => setLeaveModalOpen(true) },
                    { keys: [modKey, 'Shift', 'S'], label: 'Submit Daily Standup', action: () => setStandupModalOpen(true) },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center justify-between p-1.5 bg-surface rounded-lg border border-line-strong hover:border-line-strong transition-colors"
                    >
                      <span className="text-[12px] text-slate-300">{s.label}</span>
                      <div className="flex items-center gap-1">
                        {s.keys.map((k, i) => (
                          <kbd
                            key={i}
                            className="px-1.5 py-0.5 bg-elevated text-blue-300 rounded-lg border border-line-strong text-[11px] font-bold font-mono"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Navigation Chords */}
              <div className="p-3 bg-app rounded-lg border border-line-strong space-y-2">
                <div className="text-[11px] font-bold font-mono uppercase text-emerald-400 border-b border-line pb-1">
                  Two-Key Chords (Press G, then Key)
                </div>
                <div className="space-y-1.5 text-xs font-mono">
                  {[
                    { chord: ['G', 'D'], label: 'Dashboard / My Day', path: '/' },
                    { chord: ['G', 'A'], label: 'Attendance & Punches', path: '/attendance' },
                    { chord: ['G', 'T'], label: 'Tasks Board', path: '/tasks' },
                    { chord: ['G', 'P'], label: 'Projects Roster', path: '/projects' },
                    { chord: ['G', 'L'], label: 'Leave & Holidays', path: '/leave' },
                    { chord: ['G', 'E'], label: 'Employee Directory', path: '/team' },
                    { chord: ['G', 'O'], label: 'Organization Structure', path: '/organization' },
                    { chord: ['G', 'S'], label: 'System Preferences', path: '/settings' },
                  ].map((c) => (
                    <div
                      key={c.label}
                      onClick={() => navigate(c.path)}
                      className="flex items-center justify-between p-1.5 bg-surface rounded-lg border border-line-strong hover:border-line-strong cursor-pointer transition-colors"
                    >
                      <span className="text-[12px] text-slate-300">{c.label}</span>
                      <div className="flex items-center gap-1">
                        {c.chord.map((k, i) => (
                          <kbd
                            key={i}
                            className="px-1.5 py-0.5 bg-elevated text-emerald-300 rounded-lg border border-line-strong text-[11px] font-bold font-mono"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: DATABASE & CLOUD STORAGE (Admin only) */}
      {/* ===================================================================== */}
      {activeTab === 'database' && isSuperAdminOrAdmin && (
        <div className="space-y-3">
          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Database className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">Cloud Storage & Services</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                ACTIVE
              </span>
            </div>

            <div className="space-y-2 text-xs font-mono pt-1">
              <div className="flex items-center justify-between p-2 bg-app rounded-lg border border-line">
                <span className="text-slate-400 text-[12px]">Storage Status</span>
                <span className="text-emerald-400 text-[12px] flex items-center gap-1">
                  <Shield className="h-3 w-3" />
                  <span>Cloud Database Connected</span>
                </span>
              </div>

              <div className="flex items-center justify-between p-2 bg-app rounded-lg border border-line">
                <span className="text-slate-400 text-[12px]">Access Architecture</span>
                <span className="text-slate-200 text-[12px]">
                  Enterprise Secure Multi-Role
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line-strong">
              <Button
                variant="destructive"
                size="sm"
                disabled
                className="h-7 text-xs font-mono rounded-md opacity-40 cursor-not-allowed"
                title="Reset seed state is permanently disabled for all users in production"
              >
                <RefreshCw className="h-3 w-3 mr-1" />
                <span>Reset Seed State (Disabled)</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB: DESKTOP APPS & CLOUD INSTALLERS */}
      {/* ===================================================================== */}
      {activeTab === 'releases' && (
        <div className="space-y-4">
          
          {/* Header Card */}
          <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-strong pb-3">
              <div className="flex items-center gap-2">
                <Laptop className="h-4 w-4 text-sky-400" />
                <div>
                  <span className="text-xs font-bold font-mono uppercase text-white block">
                    Desktop Application Packages & Cloud Releases
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Manage and distribute official Windows (.exe) and macOS (.dmg / .zip) desktop installers.
                  </span>
                </div>
              </div>

              <Button
                type="button"
                onClick={() => navigate('/download')}
                className="h-7 text-xs bg-blue-600 hover:bg-blue-500 text-white font-mono px-3 gap-1.5 rounded-md shrink-0"
              >
                <span>View Download Portal</span>
                <ExternalLink className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* Super Admin Cloudflare R2 Configuration Panel */}
          {canManageReleases && (
            <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-line-strong pb-2">
                <div className="flex items-center gap-2">
                  <Server className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-xs font-bold font-mono uppercase text-white">
                    Cloudflare R2 Bucket Connection
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-[10px] font-mono px-2 py-0.5 border flex items-center gap-1',
                      r2Connected || r2Config.accountId
                        ? 'bg-emerald-950/40 text-emerald-400 border-emerald-900/50'
                        : 'bg-amber-950/40 text-amber-400 border-amber-900/50'
                    )}
                  >
                    <span className={cn('w-1.5 h-1.5 rounded-full', r2Connected || r2Config.accountId ? 'bg-emerald-400' : 'bg-amber-400')} />
                    <span>{r2Connected || r2Config.accountId ? 'R2 Configured' : 'Credentials Required'}</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowR2Config(!showR2Config)}
                    className="h-6 text-[11px] font-mono border-slate-700 px-2"
                  >
                    {showR2Config ? 'Hide Settings' : 'Configure R2'}
                  </Button>
                </div>
              </div>

              {showR2Config && (
                <form onSubmit={handleTestAndSaveR2} className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                        Cloudflare Account ID
                      </label>
                      <Input
                        type="text"
                        value={r2Config.accountId}
                        onChange={(e) => setR2Config({ ...r2Config, accountId: e.target.value.trim() })}
                        placeholder="e.g. 7c9a6f1e5d3..."
                        className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                        R2 Bucket Name
                      </label>
                      <Input
                        type="text"
                        value={r2Config.bucketName}
                        onChange={(e) => setR2Config({ ...r2Config, bucketName: e.target.value.trim() })}
                        placeholder="e.g. worknex-releases"
                        className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                        Access Key ID
                      </label>
                      <Input
                        type="text"
                        value={r2Config.accessKeyId}
                        onChange={(e) => setR2Config({ ...r2Config, accessKeyId: e.target.value.trim() })}
                        placeholder="e.g. 9b7c8e3..."
                        className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                        Secret Access Key
                      </label>
                      <div className="relative">
                        <Input
                          type={showSecretKey ? 'text' : 'password'}
                          value={r2Config.secretAccessKey}
                          onChange={(e) => setR2Config({ ...r2Config, secretAccessKey: e.target.value.trim() })}
                          placeholder="••••••••••••••••••••"
                          className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white pr-8"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecretKey(!showSecretKey)}
                          className="absolute right-2 top-2 text-slate-400 hover:text-white"
                        >
                          {showSecretKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                        Public Domain / CDN Base URL (Custom Domain or r2.dev)
                      </label>
                      <Input
                        type="url"
                        value={r2Config.publicDomain}
                        onChange={(e) => setR2Config({ ...r2Config, publicDomain: e.target.value.trim() })}
                        placeholder="https://pub-xxxx.r2.dev or https://downloads.example.com"
                        className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white"
                      />
                      <span className="text-[11px] font-mono text-slate-400">
                        Base URL used to construct direct download links for clients.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-line-strong">
                    <Button
                      type="submit"
                      disabled={isTestingR2}
                      className="h-7 bg-amber-600 hover:bg-amber-500 text-white font-mono text-xs px-3 rounded-md"
                    >
                      {isTestingR2 ? (
                        <>
                          <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                          <span>Testing R2 Connection...</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3 mr-1" />
                          <span>Test Connection & Save</span>
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Super Admin Direct Upload & Publishing Form */}
          {canManageReleases && (
            <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-line-strong pb-2">
                <div className="flex items-center gap-2">
                  <UploadCloud className="h-3.5 w-3.5 text-blue-400" />
                  <span className="text-xs font-bold font-mono uppercase text-white">
                    Publish New Desktop Release
                  </span>
                </div>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded-lg border border-blue-500/20">
                  Super Admin Exclusive
                </span>
              </div>

              {/* Mode Switcher */}
              <div className="flex items-center gap-2 border-b border-line-strong pb-2 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setUploadMode('r2_direct')}
                  className={cn(
                    'px-3 py-1 text-xs font-mono transition-all',
                    uploadMode === 'r2_direct'
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-elevated text-slate-400 hover:text-white'
                  )}
                >
                  ⚡ Direct Cloudflare R2 Upload
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('url')}
                  className={cn(
                    'px-3 py-1 text-xs font-mono transition-all',
                    uploadMode === 'url'
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-elevated text-slate-400 hover:text-white'
                  )}
                >
                  🔗 Public Download URL
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('file')}
                  className={cn(
                    'px-3 py-1 text-xs font-mono transition-all',
                    uploadMode === 'file'
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-elevated text-slate-400 hover:text-white'
                  )}
                >
                  📂 Supabase Storage (&lt; 50 MB)
                </button>
              </div>

              <form onSubmit={handleUploadReleaseSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  
                  {/* Platform Picker */}
                  <div>
                    <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                      Target Operating System
                    </label>
                    <select
                      value={uploadPlatform}
                      onChange={(e) => setUploadPlatform(e.target.value as DesktopPlatform)}
                      className="h-8 w-full rounded-md border border-line-strong bg-app px-2.5 text-xs text-white font-mono"
                    >
                      <option value="windows">Windows (.exe Setup & Portable)</option>
                      <option value="macos">macOS (.dmg & .zip Universal)</option>
                      <option value="linux">Linux (.AppImage / .deb)</option>
                    </select>
                  </div>

                  {/* Version Number */}
                  <div>
                    <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                      Release Version Tag
                    </label>
                    <Input
                      type="text"
                      value={uploadVersion}
                      onChange={(e) => setUploadVersion(e.target.value)}
                      placeholder="e.g. 2.0.0"
                      className="h-8 bg-app border-line-strong text-xs font-mono rounded-md"
                      required
                    />
                  </div>

                </div>

                {/* Input depending on mode */}
                {uploadMode === 'url' ? (
                  <div>
                    <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                      Cloudflare / CDN Public Download URL
                    </label>
                    <Input
                      type="url"
                      value={uploadDirectUrl}
                      onChange={(e) => setUploadDirectUrl(e.target.value)}
                      placeholder="https://pub-xxxx.r2.dev/WorkNex_Setup_2.0.0.exe or https://downloads.example.com/WorkNex_Setup_2.0.0.exe"
                      className="h-8 bg-app border-line-strong text-xs font-mono rounded-md text-white"
                      required={uploadMode === 'url'}
                    />
                    <p className="text-[11px] font-mono text-emerald-400 mt-1">
                      High-speed Cloudflare distribution with zero bandwidth fees.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                      Installer Binary File (.exe / .dmg / .zip)
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".exe,.dmg,.zip,.appimage,.deb"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setUploadFile(e.target.files[0]);
                        }
                      }}
                      className="block w-full text-xs font-mono text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:border-0 file:text-xs file:font-mono file:bg-blue-600 file:text-white hover:file:bg-blue-500 file:cursor-pointer cursor-pointer bg-app rounded-lg border border-line-strong p-1.5"
                      required
                    />
                    {uploadFile && (
                      <p className="text-[11px] font-mono text-emerald-400 mt-1">
                        Selected: {uploadFile.name} ({(uploadFile.size / (1024 * 1024)).toFixed(1)} MB)
                      </p>
                    )}
                  </div>
                )}

                {/* Upload Progress Bar */}
                {isUploadingRelease && uploadProgress && (
                  <div className="space-y-1.5 p-3 bg-blue-950/20 rounded-lg border border-blue-900/40">
                    <div className="flex items-center justify-between text-xs font-mono text-blue-300">
                      <span>Streaming to Cloudflare R2...</span>
                      <span>
                        {(uploadProgress.loaded / (1024 * 1024)).toFixed(1)} MB / {(uploadProgress.total / (1024 * 1024)).toFixed(1)} MB ({uploadProgress.percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 h-2 overflow-hidden">
                      <div
                        className="bg-blue-500 h-full transition-all duration-200"
                        style={{ width: `${uploadProgress.percentage}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Release Notes */}
                <div>
                  <label className="text-[11px] font-mono uppercase text-slate-400 block mb-1">
                    Changelog / Release Notes
                  </label>
                  <textarea
                    value={uploadNotes}
                    onChange={(e) => setUploadNotes(e.target.value)}
                    rows={2}
                    placeholder="e.g. Added background push notification support, faster boot times, and fixed attendance regularization."
                    className="w-full bg-app border border-line-strong text-xs font-mono p-2 text-white rounded-md focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Submit Action */}
                <div className="flex items-center justify-between pt-2 border-t border-line-strong">
                  <span className="text-[11px] font-mono text-slate-500">
                    {uploadMode === 'r2_direct' ? 'Direct S3 chunked upload to Cloudflare R2' : 'Direct download registration'}
                  </span>

                  <Button
                    type="submit"
                    disabled={isUploadingRelease || (uploadMode !== 'url' && !uploadFile)}
                    className="h-8 bg-blue-600 hover:bg-blue-500 text-white font-mono text-xs gap-1.5 px-4 rounded-md disabled:opacity-50"
                  >
                    {isUploadingRelease ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-3.5 w-3.5" />
                        <span>
                          {uploadMode === 'r2_direct' ? 'Upload to Cloudflare R2' : `Publish ${uploadPlatform.toUpperCase()} Release`}
                        </span>
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Cloudflare R2 Object Explorer & URL Viewer */}
          {canManageReleases && (
            <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-line-strong pb-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-3.5 w-3.5 text-sky-400" />
                  <span className="text-xs font-bold font-mono uppercase text-white">
                    Cloudflare R2 Bucket Explorer ({r2Objects.length} files)
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchR2ObjectsList()}
                  disabled={isLoadingR2Objects || !r2Config.accountId}
                  className="h-6 text-[11px] font-mono border-slate-700 px-2 text-slate-300"
                >
                  <RefreshCw className={cn('h-2.5 w-2.5 mr-1', isLoadingR2Objects && 'animate-spin')} />
                  <span>Refresh Bucket</span>
                </Button>
              </div>

              {r2Objects.length === 0 ? (
                <div className="text-center py-6 text-xs font-mono text-slate-400 border border-dashed border-slate-800">
                  {r2Config.accountId ? 'No installer packages found in this R2 bucket. Upload a release above!' : 'Configure your Cloudflare R2 credentials above to explore bucket files.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {r2Objects.map((item) => (
                    <div
                      key={item.key}
                      className="p-3 bg-app rounded-lg border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-white font-medium truncate flex items-center gap-1.5">
                          <FileCode className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                          <span className="truncate">{item.key}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400">
                          <span>Size: {(item.size / (1024 * 1024)).toFixed(1)} MB</span>
                          {item.lastModified && <span>{formatDate(item.lastModified)}</span>}
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-400 hover:underline flex items-center gap-0.5 truncate max-w-xs"
                          >
                            <span>{item.url}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCopyR2Url(item.url, item.key)}
                          className="h-7 text-[12px] font-mono border-slate-700 hover:bg-blue-600 hover:text-white"
                        >
                          {copiedKey === item.key ? (
                            <>
                              <Check className="h-3 w-3 mr-1 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 mr-1" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const platform: DesktopPlatform = item.key.toLowerCase().includes('mac') || item.key.endsWith('.dmg') ? 'macos' : 'windows';
                            handleSetR2ObjectAsActiveRelease(item, platform);
                          }}
                          className="h-7 text-[12px] font-mono border-emerald-900/60 bg-emerald-950/20 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                        >
                          <span>Set Active Release</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteR2Object(item.key)}
                          className="h-7 text-red-400 hover:bg-red-950/30 p-1.5"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Active Cloud Releases List */}
          <div className="rounded-lg border border-line-strong bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">
                  Active Cloud Distributed Installers ({appReleases.length})
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchAppReleases()}
                className="h-6 text-[11px] font-mono border-slate-700 px-2 text-slate-300"
              >
                <RefreshCw className="h-2.5 w-2.5 mr-1" />
                <span>Sync</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {appReleases.map((release) => (
                <div
                  key={release.id || release.platform}
                  className="p-3.5 bg-app rounded-lg border border-line space-y-3 relative group"
                >
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <div className="flex items-center gap-2">
                      {release.platform === 'macos' ? (
                        <AppleLogo className="h-4 w-4 text-slate-100 fill-current" />
                      ) : (
                        <WindowsLogo className="h-4 w-4 text-sky-400 fill-current" />
                      )}
                      <span className="text-xs font-bold font-mono text-white uppercase">
                        {release.platform === 'macos' ? 'macOS Installer' : 'Windows Setup'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[11px] font-mono font-bold">
                        v{release.version}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs font-mono">
                    <div className="text-slate-300 font-medium truncate flex items-center gap-1">
                      <FileCode className="h-3 w-3 text-slate-500 shrink-0" />
                      <span className="truncate">{release.file_name}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Size: {(release.file_size / (1024 * 1024)).toFixed(1)} MB</span>
                      <span>{formatDate(release.uploaded_at)}</span>
                    </div>
                    {release.release_notes && (
                      <p className="text-[11px] text-slate-400 pt-1 line-clamp-2">
                        {release.release_notes}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-line flex items-center justify-between">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (release.file_url && release.file_url !== '#') {
                          window.open(release.file_url, '_blank');
                        } else {
                          toast.info(`Installer v${release.version} can be compiled locally via build scripts.`);
                        }
                      }}
                      className="h-6 text-[11px] font-mono border-slate-700 hover:bg-blue-600 hover:text-white px-2.5"
                    >
                      <Download className="h-3 w-3 mr-1" />
                      <span>Download</span>
                    </Button>

                    {canManageReleases && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteRelease(release.platform)}
                        className="h-6 text-[11px] font-mono text-rose-400 hover:text-rose-200 hover:bg-rose-950/40 px-2"
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        <span>Delete</span>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: ORGANIZATION STRUCTURE SHORTCUT */}
      {/* ===================================================================== */}
      {activeTab === 'organization' && (
        <div className="space-y-3">
          {organization && (
            <form
              onSubmit={handleSaveWorkspace}
              className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-line-strong pb-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-3.5 w-3.5 text-blue-400" />
                  <span className="text-xs font-bold font-mono uppercase text-white">Workspace</span>
                </div>
                <span className="text-[10px] font-mono px-1.5 rounded-lg border border-line-strong text-slate-400 uppercase">
                  {organization.plan} plan
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-400">Organisation name</span>
                  <Input
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    maxLength={80}
                    disabled={!isOrgOwner}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-400">Time zone</span>
                  <select
                    value={wsTimezone}
                    onChange={(e) => setWsTimezone(e.target.value)}
                    disabled={!isOrgOwner}
                    className="h-9 w-full rounded-md border border-line-strong bg-app px-2.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-60"
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500">
                  {isOrgOwner
                    ? 'Shown to everyone in your organisation.'
                    : 'Only your Super Admin can change these settings.'}
                </span>
                {isOrgOwner && (
                  <Button
                    type="submit"
                    disabled={
                      savingWorkspace ||
                      (wsName.trim() === organization.name && wsTimezone === organization.timezone)
                    }
                    className="h-7 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium px-3 rounded-md"
                  >
                    {savingWorkspace ? 'Saving…' : 'Save changes'}
                  </Button>
                )}
              </div>
            </form>
          )}

          <div className="rounded-lg border border-line-strong bg-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-line-strong pb-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-blue-400" />
                <span className="text-xs font-bold font-mono uppercase text-white">{organization?.name ?? 'WorkNex'} — Departments & Roles</span>
              </div>

              <Button
                onClick={() => navigate('/organization')}
                className="h-7 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium px-3 gap-1 rounded-md"
              >
                <span>Open Organization</span>
                <ArrowRight className="h-3 w-3" />
              </Button>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 bg-app rounded-lg border border-line space-y-1">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="text-[12px]">Departments</span>
                  <Building2 className="h-3.5 w-3.5 text-blue-400" />
                </div>
                <div className="text-xl font-bold font-mono text-white">{departments.length}</div>
                <span className="text-[10px] text-slate-500 font-mono">Active units</span>
              </div>

              <div className="p-3 bg-app rounded-lg border border-line space-y-1">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="text-[12px]">Designations</span>
                  <Award className="h-3.5 w-3.5 text-amber-400" />
                </div>
                <div className="text-xl font-bold font-mono text-white">{designations.length}</div>
                <span className="text-[10px] text-slate-500 font-mono">Job titles</span>
              </div>

              <div className="p-3 bg-app rounded-lg border border-line space-y-1">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="text-[12px]">Employees</span>
                  <Users2 className="h-3.5 w-3.5 text-emerald-400" />
                </div>
                <div className="text-xl font-bold font-mono text-white">{profiles.length}</div>
                <span className="text-[10px] text-slate-500 font-mono">Staff headcount</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
