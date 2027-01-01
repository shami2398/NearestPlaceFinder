import { useReducer, useSyncExternalStore } from 'react';
import { BenchmarkLab } from './components/BenchmarkLab';
import { Dashboard } from './components/Dashboard';
import { ExperimentLab } from './components/ExperimentLab';
import { Visualization } from './components/Visualization';
import { initialScenarioState, scenarioReducer } from './lib/scenarioState';
import { useBenchmarks } from './lib/useBenchmarks';
import { useExperiments } from './lib/useExperiments';

const pages = [
  { hash: '#dashboard', title: 'Dashboard' },
  { hash: '#visualization', title: 'Live Visualization' },
  { hash: '#benchmark', title: 'Benchmark Lab' },
  { hash: '#experiment', title: 'Experiment Lab' },
] as const;

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  const page = (pages.find((p) => p.hash === hash) ?? pages[0]).hash;
  const [scenario, dispatch] = useReducer(scenarioReducer, initialScenarioState);
  const benchmarks = useBenchmarks();
  const experiments = useExperiments();

  return (
    <main className="mx-auto max-w-6xl p-4 lg:p-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h1 className="text-2xl font-bold">NearestPlaceFinder</h1>
        <nav className="flex flex-wrap gap-1 text-sm font-medium">
          {pages.map((p) => (
            <a
              key={p.hash}
              href={p.hash}
              aria-current={p.hash === page ? 'page' : undefined}
              className="rounded-md px-3 py-1.5 hover:bg-slate-200 aria-[current=page]:bg-slate-800 aria-[current=page]:text-white"
            >
              {p.title}
            </a>
          ))}
        </nav>
      </header>

      {page === '#dashboard' && (
        <Dashboard experiment={experiments.history[0]} replies={benchmarks.replies} />
      )}
      {/* These stay mounted, so switching pages loses neither playback nor typed settings. */}
      <div hidden={page !== '#visualization'}>
        <Visualization state={scenario} dispatch={dispatch} active={page === '#visualization'} />
      </div>
      <div hidden={page !== '#benchmark'}>
        <BenchmarkLab benchmarks={benchmarks} blocked={experiments.progress !== null} />
      </div>
      <div hidden={page !== '#experiment'}>
        <ExperimentLab
          experiments={experiments}
          blocked={benchmarks.progress !== null}
          onVisualize={(generated) => {
            dispatch({ type: 'open', scenario: generated });
            window.location.hash = '#visualization';
          }}
        />
      </div>
    </main>
  );
}
