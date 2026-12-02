import { z } from "../../src/schema";

/** Input accepted when creating a login account. */
export const registrationInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(12),
});

/** Input accepted when authenticating an existing account. */
export const loginInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});
