import { z } from 'zod';

// =============================================================================
// Account plans (contract B4). Mirror of the backend's plan field.
// -----------------------------------------------------------------------------
// FREE (every account's default) or PRO. The server still sends the plan on
// the token pair's user (auth.ts), so it is parsed there. The app neither
// shows nor changes it: plans are hidden until Pro is sold through the app
// stores, and nothing calls PUT /v1/me/plan.
// =============================================================================

export const AccountPlanValues = ['FREE', 'PRO'] as const;
export const AccountPlanField = z.enum(AccountPlanValues);
