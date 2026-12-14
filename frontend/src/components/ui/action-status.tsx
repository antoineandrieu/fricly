import { alertClass } from './chrome';

export type ActionPhase = 'idle' | 'pending' | 'success' | 'error';

export function ActionStatus({ phase, message }: { phase: ActionPhase; message?: string }) {
  return (
    <>
      <p role="status" className={phase === 'pending' || phase === 'success' ? 'text-sm text-fricly-ink/70' : 'sr-only'}>
        {phase === 'pending' || phase === 'success' ? message : ''}
      </p>
      {phase === 'error' && <p role="alert" className={alertClass}>{message}</p>}
    </>
  );
}
