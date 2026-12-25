import { useState } from 'react';
import type { Translations } from '../lib/i18n';
import { isTauriRuntime } from '../lib/storage';
import {
  APP_VERSION,
  checkForAppUpdate,
  type UpdateCheckResult,
} from '../lib/updater';
import type {
  AppSettings,
  LanguageCode,
  StartTabId,
  ThemeMode,
  TilePolarity,
} from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  t: Translations;
  onSetTheme: (theme: ThemeMode) => void;
  onSetLanguage: (lang: LanguageCode) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRequestFactoryReset: () => void;
}

export function SettingsPage({
  settings,
  t,
  onSetTheme,
  onSetLanguage,
  onUpdateSettings,
  onRequestFactoryReset,
}: SettingsPageProps) {
  const tauri = isTauriRuntime();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    null,
  );

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const result = await checkForAppUpdate(APP_VERSION);
    setUpdateResult(result);
    setCheckingUpdate(false);
  };

  return (
    <div>
      {/* General: Language, Theme, Default Starting View */}
      <div className="section-header first">
        <span className="section-label">{t.generalSection}</span>
      </div>
      <div
        className="surface-padded"
        style={{ paddingTop: 4, paddingBottom: 4 }}
      >
        <div className="toggle-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.languageLabel}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.languageDesc}
            </div>
          </div>
          <div className="segmented two" style={{ width: 108, flexShrink: 0 }}>
            <button
              type="button"
              className={`seg-btn ${settings.language === 'en' ? 'active' : ''}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={() => onSetLanguage('en')}
            >
              EN
            </button>
            <button
              type="button"
              className={`seg-btn ${settings.language === 'es' ? 'active' : ''}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={() => onSetLanguage('es')}
            >
              ES
            </button>
          </div>
        </div>

        <div className="toggle-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.appearanceLabel}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.appearanceDesc}
            </div>
          </div>
          <div className="segmented two" style={{ width: 136, flexShrink: 0 }}>
            <button
              type="button"
              className={`seg-btn ${settings.theme === 'light' ? 'active' : ''}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={() => onSetTheme('light')}
            >
              {t.themeLight}
            </button>
            <button
              type="button"
              className={`seg-btn ${settings.theme === 'dark' ? 'active' : ''}`}
              style={{ height: 32, fontSize: 12 }}
              onClick={() => onSetTheme('dark')}
            >
              {t.themeDark}
            </button>
          </div>
        </div>

        <div
          className="toggle-row"
          style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.startTabLabel}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.startTabDesc}
            </div>
          </div>
          <div className="segmented">
            {(
              [
                { id: 'table', label: t.navTable },
                { id: 'history', label: t.navHistory },
                { id: 'rules', label: t.navRules },
              ] as { id: StartTabId; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`seg-btn ${settings.defaultStartTab === opt.id ? 'active' : ''}`}
                style={{ height: 34, fontSize: 12 }}
                onClick={() => onUpdateSettings({ defaultStartTab: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Behavior */}
      <div className="section-header">
        <span className="section-label">{t.behaviorSection}</span>
      </div>
      <div
        className="surface-padded"
        style={{ paddingTop: 4, paddingBottom: 4 }}
      >
        <div className="toggle-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.confirmResetLabel}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.confirmResetDesc}
            </div>
          </div>
          <button
            type="button"
            className={`toggle-switch ${settings.confirmBeforeReset ? 'on' : ''}`}
            role="switch"
            aria-checked={settings.confirmBeforeReset}
            aria-label={t.confirmResetLabel}
            onClick={() =>
              onUpdateSettings({
                confirmBeforeReset: !settings.confirmBeforeReset,
              })
            }
          >
            <span className="toggle-thumb" />
          </button>
        </div>

        <div className="toggle-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.hapticsLabel}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.hapticsDesc}
            </div>
          </div>
          <button
            type="button"
            className={`toggle-switch ${settings.hapticsEnabled ? 'on' : ''}`}
            role="switch"
            aria-checked={settings.hapticsEnabled}
            aria-label={t.hapticsLabel}
            onClick={() =>
              onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })
            }
          >
            <span className="toggle-thumb" />
          </button>
        </div>
      </div>

      {/* Scanner Defaults */}
      <div className="section-header">
        <span className="section-label">{t.scannerSection}</span>
      </div>
      <div className="surface-padded">
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
            {t.defaultContrastLabel}
          </div>
          <div
            style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
          >
            {t.defaultContrastDesc}
          </div>
        </div>
        <div className="segmented" style={{ marginBottom: 14 }}>
          {(
            [
              { id: 'auto', label: t.polarityAuto },
              { id: 'dark-pips', label: t.polarityIvory },
              { id: 'light-pips', label: t.polarityDark },
            ] as { id: TilePolarity; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`seg-btn ${settings.defaultPolarity === opt.id ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ defaultPolarity: opt.id })}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
            color: 'var(--color-muted-foreground)',
            marginBottom: 6,
          }}
        >
          <span>{t.detectionSensitivity}</span>
          <span
            className="tabular"
            style={{ color: 'var(--color-foreground)', fontWeight: 600 }}
          >
            {Math.round(settings.scannerSensitivity * 100)}%
          </span>
        </div>
        <input
          type="range"
          className="range-slider"
          min={0.1}
          max={0.95}
          step={0.05}
          value={settings.scannerSensitivity}
          onChange={(e) =>
            onUpdateSettings({ scannerSensitivity: Number(e.target.value) })
          }
        />
      </div>

      {/* Data */}
      <div className="section-header">
        <span className="section-label">{t.dataSection}</span>
      </div>
      <div className="surface-padded">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              {t.restoreDefaultsTitle}
            </div>
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.restoreDefaultsDesc}
            </div>
          </div>
          <button
            type="button"
            className="btn-danger-outline"
            onClick={onRequestFactoryReset}
          >
            {t.restoreDefaultsBtn}
          </button>
        </div>
      </div>

      {/* About / App Info */}
      <div className="section-header">
        <span className="section-label">{t.aboutSection}</span>
      </div>
      <div className="list-card">
        <div className="list-row">
          <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            {t.appName}
          </span>
          <span className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>
            {t.versionLabel} {APP_VERSION}
          </span>
        </div>
        <div className="list-row">
          <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            {t.runtimeLabel}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {tauri ? t.runtimeTauri : t.runtimeWeb}
          </span>
        </div>
        <div className="list-row">
          <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            {t.storageLabel}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t.storageValue}
          </span>
        </div>
        <div
          className="list-row"
          style={{
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: 10,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span
              style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}
            >
              {t.updatesLabel}
            </span>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
            >
              {checkingUpdate ? t.checkingUpdates : t.checkForUpdatesBtn}
            </button>
          </div>

          {updateResult?.status === 'up-to-date' && (
            <div
              className="tabular"
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.upToDate(updateResult.latestVersion)}
            </div>
          )}

          {updateResult?.status === 'none' && (
            <div
              style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}
            >
              {t.noReleasesYet}
            </div>
          )}

          {updateResult?.status === 'error' && (
            <div style={{ fontSize: 12, color: 'var(--color-destructive)' }}>
              {t.updateCheckError}
            </div>
          )}

          {updateResult?.status === 'update-available' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-muted)',
              }}
            >
              <span className="tabular" style={{ fontSize: 12.5, fontWeight: 600 }}>
                {t.updateAvailable(updateResult.latestVersion)}
              </span>
              <a
                href={updateResult.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary btn-sm"
                style={{ textDecoration: 'none' }}
              >
                {t.downloadApkBtn}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
