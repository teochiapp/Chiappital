import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { Copy, Download, List, X } from 'lucide-react';
import { portfolioSymbols } from '../../services/portfolioList';
import { colors } from '../../styles/colors';

export default function PortfolioListExport({ trades, accountType, disabled }) {
  const symbols = portfolioSymbols(trades, accountType);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const area = useRef(null);
  const trigger = useRef(null);
  const dialog = useRef(null);
  const previousAccount = useRef(accountType);

  useEffect(() => {
    if (previousAccount.current !== accountType) {
      setOpen(false);
      previousAccount.current = accountType;
    }
  }, [accountType]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    area.current?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key !== 'Tab') return;
      const controls = [...dialog.current.querySelectorAll('button:not(:disabled), textarea')];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      trigger.current?.focus();
    };
  }, [open]);

  const content = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).join('\n');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setMessage('Lista copiada. Pegala en Import Tickers de GoCharting.');
    } catch {
      area.current?.focus();
      area.current?.select();
      setMessage('Copiá el texto seleccionado con Ctrl+C o usá Descargar .txt.');
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `portafolio-${accountType || 'actual'}-gocharting.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Lista descargada.');
  };

  return <>
    <Action ref={trigger} type="button" disabled={disabled || !symbols.length}
      onClick={() => { setText(symbols.join('\n')); setMessage(''); setOpen(true); }}>
      <List size={18} /> Exportar como lista
    </Action>
    {open && <Overlay onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <Dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby="portfolio-list-title" aria-describedby="portfolio-list-help">
        <Heading><h2 id="portfolio-list-title">Exportar como lista</h2>
          <Close type="button" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={22} /></Close>
        </Heading>
        <p id="portfolio-list-help">Portafolio {accountType === 'compartida' ? 'compartido' : 'propio'} · {symbols.length} símbolos únicos.
          Copiá la lista y pegala en <strong>Import Tickers</strong> de GoCharting, un símbolo por línea.</p>
        <label htmlFor="portfolio-symbol-list">Lista de símbolos</label>
        <textarea id="portfolio-symbol-list" ref={area} value={text} spellCheck={false}
          onChange={event => { setText(event.target.value); setMessage(''); }} />
        <p>Podés editar la lista antes de copiarla. Para indicar el mercado, usá el formato de GoCharting: <code>MERCADO:SPOT:SÍMBOLO</code>.
          Los símbolos sin mercado quedan sujetos a la búsqueda de GoCharting.</p>
        <Actions>
          <Action type="button" onClick={copy} disabled={!content}><Copy size={18} /> Copiar lista</Action>
          <Action type="button" onClick={download} disabled={!content}><Download size={18} /> Descargar .txt</Action>
        </Actions>
        <Notice role="status" aria-live="polite">{message}</Notice>
      </Dialog>
    </Overlay>}
  </>;
}

const Action = styled.button`
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 8px 16px; border: 1px solid #475569; border-radius: 6px;
  background: #1e293b; color: white; font: inherit; font-size: 0.85rem; cursor: pointer;
  &:hover:not(:disabled) { border-color: ${colors.secondary}; background: #334155; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  &:focus-visible { outline: 2px solid ${colors.secondary}; outline-offset: 3px; }
`;
const Overlay = styled.div`
  position: fixed; inset: 0; z-index: 10000; background: #000a;
  display: flex; align-items: center; justify-content: center; padding: 1rem;
`;
const Dialog = styled.div`
  width: 100%; max-width: 620px; max-height: 90vh; overflow-y: auto;
  background: #0f172a; color: #e2e8f0; padding: 1.5rem; border-radius: 14px; border: 1px solid #334155;
  h2 { margin: 0; font-size: 1.3rem; }
  p { color: #94a3b8; line-height: 1.6; font-size: 0.9rem; }
  label { display: block; margin-bottom: 0.5rem; }
  textarea { box-sizing: border-box; width: 100%; min-height: 240px; resize: vertical;
    background: #1e293b; color: #f8fafc; border: 1px solid #475569; border-radius: 8px;
    padding: 1rem; font: 0.95rem/1.6 monospace; }
  textarea:focus { outline: 2px solid ${colors.secondary}; }
  code { overflow-wrap: anywhere; }
`;
const Heading = styled.div`display: flex; align-items: center; justify-content: space-between; gap: 1rem;`;
const Close = styled.button`background: none; border: none; color: #cbd5e1; cursor: pointer; padding: 8px;`;
const Actions = styled.div`display: flex; flex-wrap: wrap; gap: 0.75rem;`;
const Notice = styled.p`min-height: 1.5em; margin-bottom: 0;`;
