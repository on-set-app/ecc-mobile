export const UserRoleValues = ['TALENT', 'PRODUCER', 'ADMIN'] as const;
export type UserRole = (typeof UserRoleValues)[number];
