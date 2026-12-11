import type { ReactNode } from 'react';

export default function WorkspaceIntro({ label, title, description, action }: {
  label: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="workspace-intro flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border px-4 py-3 sm:px-6">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">{label}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>
      </div>
      {action}
    </header>
  );
}
