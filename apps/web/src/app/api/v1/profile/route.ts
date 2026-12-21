import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { researcherProfiles } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { extractClientIp } from "@/lib/rate-limit";

const profileSchema = z.object({
  careerStage: z.string().max(40).optional().nullable(),
  disciplines: z.array(z.string().max(50)).max(12).default([]),
  institutionName: z.string().max(160).optional().nullable(),
  institutionCountry: z.string().max(12).optional().nullable(),
  citizenshipCountry: z.string().max(12).optional().nullable(),
  researchSummary: z.string().max(2500).optional().nullable(),
});

export async function GET(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const [profile] = await db
    .select()
    .from(researcherProfiles)
    .where(eq(researcherProfiles.userId, id.userId))
    .limit(1);

  return NextResponse.json({ profile: profile ?? null });
}

export async function PUT(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = profileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile payload" }, { status: 400 });
  }

  const db = getDb();
  const [saved] = await db
    .insert(researcherProfiles)
    .values({
      userId: id.userId,
      careerStage: parsed.data.careerStage ?? null,
      disciplines: parsed.data.disciplines,
      institutionName: parsed.data.institutionName ?? null,
      institutionCountry: parsed.data.institutionCountry ?? null,
      citizenshipCountry: parsed.data.citizenshipCountry ?? null,
      researchSummary: parsed.data.researchSummary ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: researcherProfiles.userId,
      set: {
        careerStage: parsed.data.careerStage ?? null,
        disciplines: parsed.data.disciplines,
        institutionName: parsed.data.institutionName ?? null,
        institutionCountry: parsed.data.institutionCountry ?? null,
        citizenshipCountry: parsed.data.citizenshipCountry ?? null,
        researchSummary: parsed.data.researchSummary ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();

  return NextResponse.json({ profile: saved });
}
