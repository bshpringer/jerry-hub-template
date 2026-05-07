"use client";

import React, { useRef, useEffect } from "react";

interface GrowingTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
}

export default function GrowingTextarea({ value, onChange, ...props }: GrowingTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      const scrollHeight = textarea.scrollHeight;
      // 64px is our baseline for 1 line with 20px padding
      textarea.style.height = `${Math.max(scrollHeight, 64)}px`;
    }
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  // Determine if we should use the "centered" or "multiline" padding
  const isMultiline = value.includes('\n') || (textareaRef.current && textareaRef.current.scrollHeight > 64);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={onChange}
      rows={1}
      className={`no-scrollbar w-full ${isMultiline ? 'textarea-multiline' : 'textarea-centered'} ${props.className || ''}`}
      style={{
        display: 'block',
        width: '100%',
        resize: 'none',
        overflow: 'hidden',
        transition: 'padding 0.1s ease',
        borderRadius: '12px',
        border: '1px solid var(--border-color)',
        fontSize: '16px',
        outline: 'none',
        fontFamily: 'inherit',
        backgroundColor: 'white',
        boxSizing: 'border-box',
        minHeight: '64px',
        ...props.style,
      }}
      {...props}
    />
  );
}
