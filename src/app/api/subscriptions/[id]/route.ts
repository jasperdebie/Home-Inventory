import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applySubscriptionPatch, isUuid } from '@/lib/subscriptions/validate';
import { findSubscription } from '@/lib/subscriptions/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Abonnement niet gevonden' }, { status: 404 });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const sub = await findSubscription(id);
    return sub ? NextResponse.json(sub) : notFound();
  } catch (error) {
    console.error('Subscription query failed', error);
    return NextResponse.json({ error: 'Abonnement laden mislukt' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findSubscription(id);
    if (!current) return notFound();

    const parsed = applySubscriptionPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const v = parsed.value;

    await sql`
      UPDATE subscriptions SET
        name = ${v.name},
        provider = ${v.provider},
        category = ${v.category},
        amount_eur = ${v.amount_eur},
        billing_cycle = ${v.billing_cycle},
        owner = ${v.owner},
        shared_with = ${v.shared_with},
        status = ${v.status},
        renewal_date = ${v.renewal_date},
        notice_days = ${v.notice_days},
        auto_renew = ${v.auto_renew},
        manage_url = ${v.manage_url},
        notes = ${v.notes}
      WHERE id = ${id}
    `;
    return NextResponse.json(await findSubscription(id));
  } catch (error) {
    console.error('Update subscription failed', error);
    return NextResponse.json({ error: 'Abonnement opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const rows = await sql`DELETE FROM subscriptions WHERE id = ${id} RETURNING id`;
    if (rows.length === 0) return notFound();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete subscription failed', error);
    return NextResponse.json({ error: 'Abonnement verwijderen mislukt' }, { status: 500 });
  }
}
