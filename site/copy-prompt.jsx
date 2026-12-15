import React, { useState } from 'react';

export function CopyPrompt({ prompt, text, label, disabled }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage('Prompt copied.');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(text.current);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      setMessage('Prompt selected. Use your device’s copy command.');
    }
  }
  return <>
    <button className="primary" type="button" onClick={copy} disabled={disabled}>{label}</button>
    <span role="status">{message}</span>
  </>;
}
