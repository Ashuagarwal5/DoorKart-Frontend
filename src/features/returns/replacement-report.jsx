'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DataTable } from '@/components/ui/data-table';
import { QueryView, TextSkeleton } from '@/components/ui/states';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchReplacementReport } from '@/services/api/returns-api';
import { formatCurrency } from '@/utils/money';

import { PeriodPicker } from './period-picker';
import { FAULT_REASON_LABEL } from './replacement-model';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
/** A cost, or honestly "not known" where the shop never entered a purchase price. */
const costText = (row) => (row.unitsWithoutCost === row.units ? 'Not known' : `${formatCurrency(row.costPaise)}${row.unitsWithoutCost > 0 ? ' or more' : ''}`);

const COLUMNS = [
  {
    key: 'product',
    header: 'Product',
    cell: (row) => (
      <div>
        <Link href={`/products/${row.id}/edit`} className="font-semibold text-fg hover:text-primary hover:underline">{row.name}</Link>
        <span className="block font-mono text-[11px] text-muted">{row.sku}</span>
      </div>
    ),
  },
  { key: 'units', header: 'Replaced', align: 'right', cell: (row) => plural(row.units, 'unit') },
  { key: 'reasons', header: 'What was wrong', cell: (row) => Object.entries(row.reasons).map(([reason, count]) => `${FAULT_REASON_LABEL[reason] ?? reason} ${count}`).join(', ') },
  {
    key: 'cost',
    header: 'Cost to the shop',
    align: 'right',
    cell: (row) => (
      <div>
        <span className="font-semibold text-fg">{costText(row)}</span>
        {row.unitsWithoutCost > 0 ? <span className="block text-xs text-muted">{plural(row.unitsWithoutCost, 'unit')} without a cost price</span> : null}
      </div>
    ),
  },
];

/** Which products had to be replaced, why, and what it cost: the number that says which supplier to talk to. */
export function ReplacementReport() {
  const [period, setPeriod] = useState({ from: '', to: '' });
  const report = useApiQuery(`replacement-report:${period.from}:${period.to}`, () => fetchReplacementReport(period.from, period.to));
  return (
    <section aria-label="Replacements report" className="mb-6 space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-fg">Replacements</h2>
          <p className="text-xs text-muted">Faulty items you replaced, by the day the good one was delivered. They are not in your sales figures.</p>
        </div>
        <PeriodPicker period={period} onChange={setPeriod} />
      </div>
      <QueryView query={report} skeleton={<TextSkeleton lines={3} />}>
        {(data) =>
          data.replacements === 0 ? (
            <p className="rounded-xl bg-bg px-4 py-5 text-center text-sm text-muted">Nothing was replaced in this period.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-fg">
                <strong>{plural(data.replacements, 'replacement')}</strong> with {plural(data.units, 'unit')}, costing the shop <strong>{costText(data).toLowerCase()}</strong>.{' '}
                {data.reasons.map(({ reason, count }) => `${FAULT_REASON_LABEL[reason] ?? reason}: ${count}`).join(' · ')}
              </p>
              <DataTable caption="Replaced products" columns={COLUMNS} rows={data.products} getKey={(row) => row.id} />
            </>
          )
        }
      </QueryView>
    </section>
  );
}
