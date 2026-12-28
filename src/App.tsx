import {useState} from 'react';
import {Download} from 'lucide-react';
import {Pixel8aFrame} from './components/phone/Pixel8aFrame';
import {FirstRunSetup} from './components/screens/FirstRunSetup';
import {JourneyScreen} from './components/screens/JourneyScreen';
import {PapersScreen} from './components/screens/PapersScreen';
import {SessionsScreen} from './components/screens/SessionsScreen';
import {SettingsScreen} from './components/screens/SettingsScreen';
import {StudyScreen} from './components/screens/StudyScreen';
import {WidgetsShowcase} from './components/widgets/WidgetsShowcase';
import {useTrackerStore} from './store/useTrackerStore';
import {AppTab} from './types/icab';

const TOP_LINKS: {id: AppTab; label: string}[] = [
  {id: 'journey', label: 'Journey'},
  {id: 'papers', label: 'Papers'},
  {id: 'sessions', label: 'Sessions'},
  {id: 'study', label: 'Study'},
  {id: 'settings', label: 'Settings'},
];

export default function App() {
  const store = useTrackerStore();
  const [activeTab, setActiveTab] = useState<AppTab>('journey');
  const needsOnboarding = !store.state.articleship.hasCompletedOnboarding;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{backgroundColor: 'var(--studio-bg)', color: 'var(--m3-on-surface)'}}
    >
      {/* Clean 3-zone top bar */}
      <header
        className="sticky top-0 z-40 backdrop-blur-xl border-b"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--studio-surface) 88%, transparent)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('journey')}
            className="text-[19px] font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            CA Tracker
          </button>

          <nav className="hidden md:flex items-center gap-6 text-[14px] font-medium">
            {TOP_LINKS.map((link) => {
              const active = activeTab === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => setActiveTab(link.id)}
                  className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                    active ? 'font-semibold border-b-2' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{
                    borderColor: active ? 'var(--m3-primary)' : 'transparent',
                    color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={store.exportJson}
            className="h-9 px-4 rounded-full text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 press-scale transition-transform"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            Export backup
          </button>
        </div>
      </header>

      {/* Main Side-by-Side Preview: Pixel 8a Phone Screen + Live Widgets */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-7 lg:py-9">
        <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-8 lg:gap-12 items-start">
          {/* Left: Interactive Pixel 8a Phone Screen */}
          <div className="flex flex-col items-center">
            <Pixel8aFrame
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              focusTimer={store.state.focusTimer}
              hideNav={needsOnboarding}
            >
              {needsOnboarding ? (
                <FirstRunSetup
                  state={store.state}
                  onComplete={(payload) => {
                    store.completeFirstTimeSetup(payload);
                    setActiveTab('journey');
                  }}
                />
              ) : (
                <>
                  {activeTab === 'journey' && (
                    <JourneyScreen
                      state={store.state}
                      onNavigate={setActiveTab}
                      onUpdateArticleship={store.updateArticleshipDates}
                      onToggleArticleshipConfirm={store.toggleArticleshipConfirm}
                      onUpdateSessionDate={store.updateUpcomingSessionDate}
                      onStartQuickFocus={() => {
                        if (!store.state.focusTimer.running) {
                          store.startPauseFocusTimer();
                        }
                        setActiveTab('study');
                      }}
                    />
                  )}

                  {activeTab === 'papers' && (
                    <PapersScreen
                      state={store.state}
                      onToggleChapterPart={store.toggleChapterPart}
                      onTogglePastPaper={store.togglePastPaper}
                      onSetPastPaperTarget={store.setPastPaperTarget}
                      onSetTargetHours={store.setPaperTargetHours}
                      onSetActiveRound={store.setActiveRoundView}
                      onStartRevisionRound={(paperId) => store.startRevisionRound(paperId)}
                      onAddPastPaperSession={store.addPastPaperSession}
                      onRemovePastPaperSession={store.removePastPaperSession}
                    />
                  )}

                  {activeTab === 'sessions' && (
                    <SessionsScreen
                      state={store.state}
                      onUpdateSessionDate={store.updateUpcomingSessionDate}
                      onUpsertEntry={store.upsertSessionEntry}
                      onRemoveEntry={store.removeSessionEntry}
                      onAddSession={(name, startDate) => store.addExamSession(name, startDate, false)}
                      onAdvanceToNov2027={store.advanceToNovember2027}
                      onAddImprovement={store.addImprovementPoint}
                      onToggleImprovement={store.toggleImprovementPoint}
                      onDeleteImprovement={store.deleteImprovementPoint}
                    />
                  )}

                  {activeTab === 'study' && (
                    <StudyScreen
                      state={store.state}
                      onSetFocusConfig={store.setFocusConfig}
                      onStartPause={store.startPauseFocusTimer}
                      onReset={store.resetFocusTimer}
                      onSaveFocus={store.saveAndResetFocusTimer}
                      onAddLog={store.addStudyLog}
                      onUpdateLog={store.updateStudyLog}
                      onDeleteLog={store.deleteStudyLog}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsScreen
                      state={store.state}
                      onUpdatePersonalInfo={store.updatePersonalInfo}
                      onSetTheme={store.setThemeMode}
                      onSetColorPalette={store.setColorPalette}
                      onSetHaptics={store.setHapticsEnabled}
                      onUpdateReleaseConfig={store.updateReleaseConfig}
                      onToggleVerificationStep={store.toggleVerificationStep}
                      onExport={store.exportJson}
                      onImport={store.importJson}
                      onReopenSetup={store.reopenFirstTimeSetup}
                      onResetAll={store.resetAllData}
                    />
                  )}
                </>
              )}
            </Pixel8aFrame>
            <p
              className="text-[12px] mt-3.5 text-center"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Pixel 8a · Android 17 · com.catracker.app
            </p>
          </div>

          {/* Right: Live Synced Home Screen Widgets Showcase */}
          <div className="min-w-0 lg:pt-2">
            <WidgetsShowcase
              state={store.state}
              onNavigatePhone={setActiveTab}
              onStartPauseTimer={store.startPauseFocusTimer}
              onResetTimer={store.resetFocusTimer}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
