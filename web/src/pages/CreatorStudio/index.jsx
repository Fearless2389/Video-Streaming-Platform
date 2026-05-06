import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const tabs = [
  { to: '/studio', label: 'Dashboard', end: true },
  { to: '/studio/videos', label: 'Videos' },
  { to: '/studio/analytics', label: 'Analytics' },
];

export default function CreatorStudio() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
      <aside className="md:sticky md:top-20 self-start">
        <h2 className="text-lg font-semibold mb-3">Creator Studio</h2>
        <nav className="flex md:flex-col gap-1 text-sm">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                'px-3 h-9 inline-flex md:flex items-center rounded ' +
                (isActive ? 'bg-surface text-white' : 'text-muted hover:text-white hover:bg-surface')
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <section>
        <Outlet />
      </section>
    </div>
  );
}
