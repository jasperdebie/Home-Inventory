import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseSubscriptionInput } from '@/lib/subscriptions/validate';
import { findSubscription, findSubscriptions } from '@/lib/subscriptions/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findSubscriptions());
  } catch (error) {
    console.error('Subscriptions query failed', error);
    return NextResponse.json({ error: 'Abonnementen laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseSubscriptionInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO subscriptions (
        name, provider, category, amount_eur, billing_cycle, owner, shared_with,
        status, renewal_date, notice_days, auto_renew, manage_url, notes
      )
      VALUES (
        ${v.name}, ${v.provider}, ${v.category}, ${v.amount_eur}, ${v.billing_cycle}, ${v.owner}, ${v.shared_with},
        ${v.status}, ${v.renewal_date}, ${v.notice_days}, ${v.auto_renew}, ${v.manage_url}, ${v.notes}
      )
      RETURNING id
    `;
    return NextResponse.json(await findSubscription(row.id), { status: 201 });
  } catch (error) {
    console.error('Create subscription failed', error);
    return NextResponse.json({ error: 'Abonnement opslaan mislukt' }, { status: 500 });
  }
}
