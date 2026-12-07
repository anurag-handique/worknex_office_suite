/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Sun,
  CheckSquare,
  Clock,
  CalendarDays,
  FolderKanban,
  MessageSquareShare,
  Video,
  Users2,
  BarChart3,
  Settings,
  GitFork,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/Avatar';
import appIcon from '@/assets/app-icon.png';

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  badge: number | null;
  tour?: string;
}

export function Sidebar() {
  const { currentUser, activeRole, organization } = useAuthStore();
  const { leaveRequests, tasks } = useDataStore();
  const { sidebarCollapsed: collapsed, toggleSidebar } = useUIStore();

  const isManagerOrAdmin = activeRole === 'manager' || activeRole === 'admin' || activeRole === 'super_admin';
  const pendingLeaveCount = isManagerOrAdmin ? leaveRequests.filter((l) => l.status === 'pending').length : 0;
  const myPendingTasksCount = tasks.filter((t) => t.assignee_id === currentUser?.id && t.status !== 'done').length;

  const navGroups: { group: string; items: NavItem[] }[] = [
    {
      group: 'Workspace',
      items: [
        { to: '/', label: 'My Day', icon: Sun, badge: null },
        { to: '/tasks', label: 'Tasks', icon: CheckSquare, badge: myPendingTasksCount || null },
        { to: '/attendance', label: 'Attendance', icon: Clock, badge: null },
      ],
    },
    {
      group: 'Collaborate',
      items: [
        { to: '/standup', label: 'Daily Standup', icon: MessageSquareShare, badge: null },
        { to: '/meetings', label: 'Meetings', icon: Video, badge: null },
        { to: '/projects', label: 'Projects', icon: FolderKanban, badge: null },
        { to: '/leave', label: 'Leave & Holidays', icon: CalendarDays, badge: pendingLeaveCount || null },
      ],
    },
    {
      group: 'Organization',
      items: [
        ...(isManagerOrAdmin
          ? [
              { to: '/team', label: 'Team', icon: Users2, badge: null, tour: 'nav-team' },
              { to: '/organization', label: 'Departments & Roles', icon: GitFork, badge: null },
            ]
          : []),
        { to: '/reports', label: 'Reports', icon: BarChart3, badge: null },
        { to: '/settings', label: 'Settings', icon: Settings, badge: null },
      ],
    },
  ];

  return (
    <aside
      data-tour="nav"
      className={cn(
        'relative z-30 flex shrink-0 select-none flex-col border-r border-line bg-app transition-[width] duration-200 ease-out',
        collapsed ? 'w-[68px]' : 'w-[232px]'
      )}
    >
      {/* Brand */}
      <div className={cn('flex h-14 items-center gap-2.5 border-b border-line', collapsed ? 'justify-center px-0' : 'px-4')}>
        <img src={appIcon} alt="WorkNex" className="h-8 w-8 shrink-0 rounded-lg" />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <div className="font-display text-[15px] font-extrabold tracking-tight text-white">
              Work<span className="wnx-gradient-text">Nex</span>
            </div>
            <div className="truncate text-[10.5px] font-medium text-slate-500" title={organization?.name}>
              {organization?.name || 'Workforce, simplified'}
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-4" aria-label="Main">
        {navGroups.map((grp) => (
          <div key={grp.group}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-line-strong/70" />
            ) : (
              <div className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-slate-500">{grp.group}</div>
            )}
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={collapsed ? item.label : undefined}
                    data-tour={item.tour}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex h-9 items-center gap-3 rounded-lg text-[13px] font-medium transition-colors',
                        collapsed ? 'justify-center px-0' : 'px-2.5',
                        isActive
                          ? 'bg-blue-500/[0.14] text-white'
                          : 'text-slate-400 hover:bg-elevated hover:text-slate-100'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-blue-400" />}
                        <Icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-blue-300' : 'text-slate-500 group-hover:text-slate-300')} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {item.badge !== null &&
                          (collapsed ? (
                            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-400 ring-2 ring-app" />
                          ) : (
                            <span className="ml-auto rounded-full bg-blue-500/20 px-2 py-px text-[11px] font-semibold text-blue-200">
                              {item.badge}
                            </span>
                          ))}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer: profile + collapse */}
      <div className="border-t border-line p-3">
        {!collapsed && (
          <NavLink
            to="/settings"
            className="mb-2 flex items-center gap-2.5 rounded-xl border border-line-strong/60 bg-surface px-2.5 py-2 transition hover:border-line-strong hover:bg-elevated"
          >
            <UserAvatar name={currentUser.full_name} avatarUrl={currentUser.avatar_url} size="sm" className="h-8 w-8 rounded-full text-[11px]" />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[12.5px] font-semibold text-white">{currentUser.full_name}</div>
              <div className="truncate text-[11px] capitalize text-slate-500">{activeRole.replace('_', ' ')}</div>
            </div>
          </NavLink>
        )}
        <button
          onClick={toggleSidebar}
          className={cn(
            'flex h-8 w-full items-center gap-2 rounded-lg text-[12px] font-medium text-slate-500 transition hover:bg-elevated hover:text-slate-200',
            collapsed ? 'justify-center' : 'px-2.5'
          )}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
