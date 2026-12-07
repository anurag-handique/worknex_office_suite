-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
-- Proprietary and confidential. Unauthorized copying, rebranding or
-- redistribution is strictly prohibited. See LICENSE.
-- Add decline_reason column to meeting_participants table if not exists
alter table if exists public.meeting_participants 
add column if not exists decline_reason text;
