# Projects (producer dashboard)

**Route:** `/(tabs)/projects` · **File:** `app/(tabs)/projects.tsx`
**Who sees it:** signed-in producers (tab hidden for talent; talent deep-links see a placeholder)

> **Project team (B6).** While the producer has pending project invitations, a row "N project invitations" above the list opens `/project-invites`; the count is read with the list (pull to refresh waits for it) and a failed read hides the row. Projects the producer joined are listed too; their card adds "Shared by {company} · {role}".

## Purpose
Producer's list of their own projects with status badges, plus the primary "create project" entry point (persistent FAB).

## Entry points
- "Projects" tab (producer tab bar)
- Deep-link as talent → `NotProducerView` placeholder (no redirect)

## UI structure
- Header: "Your projects" (display) + `NotificationBell`
- `ScrollView` of `ProjectListItem` cards: project title + `ProjectStatusBadge`, meta line "City, Governorate · N role(s)" (or "No roles yet")
- Persistent gold FAB "＋ New +" anchored to the trailing edge (RTL-aware via `I18nManager.isRTL`), floating above the tab bar; shown for both empty and populated lists

## States
- Session hydrating: centered spinner (avoids flashing "for producers" during app start)
- Not producer: "For producers" / "Projects show up here when you sign in with a producer account."
- Loading: centered spinner
- Error (first load only): "Could not load" + message + "Try again"
- Empty: "Post your first project" / "Talent finds work through the projects you publish here." + "New +" button
- Pull-to-refresh; post-first-load failures keep stale data silently

## Actions & navigation out
- Refresh → `listOwnProjects()` (project-client), refetched on every focus
- Tap project card → `/projects/[id]`
- FAB / empty-state "New +" → `/projects/new`
- Bell → notifications

## Notes
- No pagination — full list in one fetch.
- FAB offsets itself by a hardcoded `TAB_BAR_HEIGHT = 56` + safe-area bottom inset.
