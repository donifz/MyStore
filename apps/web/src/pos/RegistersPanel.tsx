import { FormEvent, useState } from 'react';
import { api, errorText } from '../api/client';
import type { Register } from '../api/types';

/** Owner settings: add, rename and switch off cash registers. */
export default function RegistersPanel({
  shopId,
  registers,
  onChange,
}: {
  shopId: string;
  registers: Register[];
  onChange: (registers: Register[]) => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(path: string, method: string, body: object) {
    setBusy(true);
    setError('');
    try {
      onChange(
        await api<Register[]>(`/shops/${shopId}/pos/registers${path}`, {
          method,
          body,
        }),
      );
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (await save('', 'POST', { name })) setName('');
  }
  function rename(register: Register, value: string) {
    if (value.trim() && value.trim() !== register.name)
      void save(`/${register.id}`, 'PUT', {
        name: value,
        active: register.active,
      });
  }

  return (
    <section className="panel page-stack" aria-label="Кассы магазина">
      <h2>Кассы магазина</h2>
      <p className="muted">
        На каждой кассе своя смена и свои наличные. Продавцы могут работать
        одновременно, каждый под своим входом.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {registers.map((register) => (
        <div key={register.id} className="toolbar">
          <label>
            Название кассы
            <input
              key={register.name}
              defaultValue={register.name}
              maxLength={60}
              disabled={busy}
              onBlur={(e) => rename(register, e.target.value)}
            />
          </label>
          <span className="badge">
            {register.shift
              ? `Смена: ${register.shift.email}`
              : register.active
                ? 'Свободна'
                : 'Отключена'}
          </span>
          <button
            type="button"
            disabled={
              busy ||
              !!register.shift ||
              (register.active &&
                registers.filter((r) => r.active).length === 1)
            }
            onClick={() =>
              void save(`/${register.id}`, 'PUT', {
                name: register.name,
                active: !register.active,
              })
            }
          >
            {register.active ? 'Отключить' : 'Включить'}
          </button>
        </div>
      ))}
      <form className="toolbar" onSubmit={(e) => void add(e)}>
        <label>
          Новая касса
          <input
            required
            maxLength={60}
            placeholder="Касса 2"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button disabled={busy}>Добавить кассу</button>
      </form>
    </section>
  );
}
