# Changelog

All notable changes to WorkNex. Versions follow [Semantic Versioning](https://semver.org/).

Copyright © 2026 Anurag Handique. All rights reserved.

## [3.0.0] — 2026-12-08

### Added
- **Multi-organisation workspaces.** One WorkNex deployment now serves any number of organisations. Each one's people, attendance, leave, tasks, meetings and settings are kept apart by the database (Row-Level Security on an `org_id` on every table).
- **Self-service sign-up.** "Create an organisation" on the sign-in screen:
  - asks for the organisation name, your name, work email and password;
  - after you confirm your email, the first sign-in creates the workspace, fills in default departments, job titles and leave types, and makes you its Super Admin.
- **Automatic organisation detection** at sign-in, from the account's email.
- **Workspace settings** (Settings → Organization): the Super Admin can rename the organisation and set its time zone.
- The organisation's name appears in the sidebar and top bar.

### Changed
- Department, job title, leave type, project code and holiday names only need to be unique within an organisation.
- Adding an employee whose email already belongs to another organisation is refused with a clear message.
- Desktop installers (Settings → Desktop Apps) can only be published by the WorkNex platform owner.
- The app no longer shows sample data, or another account's cached data, when connected to the cloud.
- Sign-in screen refresh: an interactive particle field and a curved brand panel.

### Database
- New `scripts/multitenant_setup.sql` upgrades an existing database in place and can be re-run safely. Existing data moves into an organisation called "My Organization", and the earliest Super Admin becomes the platform owner.
- `worknex_complete_setup.sql` now includes the multi-organisation layer and creates the platform owner's organisation from the config block (`org_name`).

### Security
- Fixed: any signed-in user could upload or delete desktop installers. Only the platform owner can now.
- Organisation admins can edit only their organisation's name, time zone, country and logo, not its plan or status.

## [2.1.0] — 2026-12-07

### Added
- **Guided onboarding** for every user on first sign-in:
  - welcome screen tailored to the user's role (employee, manager, admin);
  - first-login step to replace the administrator's temporary password, with a strength meter;
  - prompt to turn on desktop and push notifications;
  - one-minute **product tour** that spotlights the sidebar, My Day, punch-in, search, team, notifications and help.
- **Getting-started checklist** on My Day (punch in, first standup, task board, notifications, profile, tour) that ticks itself off and can be hidden.
- **Help menu** in the top bar: replay the tour, What's new, keyboard shortcuts, restore the checklist.
- **What's new** dialog shown once after each update, with an in-app changelog.
- Brand **indigo** accent (new default) in Settings → Themes.

### Changed
- **Redesigned interface**:
  - semantic colour tokens instead of hard-coded colours;
  - rounded corners, card shadows and focus rings;
  - Inter and Plus Jakarta Sans type, with small text one step larger.
- **Sidebar** now has labels, sections, a profile card and a collapse toggle.
- **Sign-in screen** rebuilt:
  - brand panel and clear form labels;
  - show/hide password and Caps Lock warning;
  - "Forgot password?" guidance and a "First time signing in?" walkthrough.
- **My Day** opens with a personal greeting; the top bar and status bar are cleaner.
- Buttons, inputs, badges, cards and dialogs restyled to the new design system.

## [2.0.1] — 2026-12-07

### Fixed
- Dates follow the local time zone everywhere:
  - the weekly timesheet no longer marks tomorrow as today;
  - punch-ins after midnight are saved under the right day;
  - Saturday overrides land on the right Saturday.

### Security
- Only admins can create employee accounts, and only a Super Admin can create or promote a Super Admin.
- Employees cannot change their own role, account status or login link.
- Roles are read only from profiles, never from user-editable account metadata.

### Changed
- Push notification delivery rebuilt with a shared-secret webhook and automatic clean-up of expired devices.
- New Windows setup wizard:
  - welcome page and license agreement;
  - per-user or all-users install and install location;
  - finish page;
  - bundled legal notices.

## [2.0.0] — 2026-12-07

### Changed
- Rebranded from TCY One to **WorkNex**: new name, logo, icons, installer and package identifiers.
- Proprietary license, copyright notices and README.
