import { ActionIcon, TextInput, type TextInputProps } from '@mantine/core';
import { Calendar } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';

type UkDateInputProps = Omit<TextInputProps, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
    value?: string | null;
    onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
};

function normalizeIso(value: unknown): string {
    if (value == null) return '';
    const text = String(value).trim();
    const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
}

function isoToUk(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function ukToIso(text: string): string | null {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
    if (!match) return null;
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return null;
    }
    return `${match[3]}-${match[2]}-${match[1]}`;
}

function maskUkDate(raw: string): string {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function emitChange(
    onChange: UkDateInputProps['onChange'],
    value: string,
) {
    if (!onChange) return;
    const target = { value } as HTMLInputElement;
    onChange({
        target,
        currentTarget: target,
    } as ChangeEvent<HTMLInputElement>);
}

export function UkDateInput({
    value,
    onChange,
    readOnly,
    disabled,
    placeholder = 'DD/MM/YYYY',
    rightSection,
    ...props
}: UkDateInputProps) {
    const iso = normalizeIso(value);
    const [text, setText] = useState(() => isoToUk(iso));
    const pickerRef = useRef<HTMLInputElement | null>(null);
    const locked = Boolean(readOnly || disabled);

    useEffect(() => {
        setText(isoToUk(iso));
    }, [iso]);

    const openPicker = () => {
        const picker = pickerRef.current;
        if (!picker || locked) return;
        try {
            picker.showPicker();
        } catch {
            picker.focus();
            picker.click();
        }
    };

    return (
        <div style={{ position: 'relative', width: '100%' }}>
            <TextInput
                {...props}
                value={text}
                placeholder={placeholder}
                readOnly={readOnly}
                disabled={disabled}
                inputMode="numeric"
                autoComplete="off"
                onChange={(event) => {
                    if (locked) return;
                    const next = maskUkDate(event.currentTarget.value);
                    setText(next);
                    if (!next) {
                        emitChange(onChange, '');
                        return;
                    }
                    const parsed = ukToIso(next);
                    if (parsed) emitChange(onChange, parsed);
                }}
                onBlur={(event) => {
                    props.onBlur?.(event);
                    if (!text) {
                        setText('');
                        return;
                    }
                    const parsed = ukToIso(text);
                    setText(parsed ? isoToUk(parsed) : isoToUk(iso));
                }}
                rightSection={
                    rightSection ?? (
                        <ActionIcon
                            variant="subtle"
                            color="gray"
                            aria-label="Choose date"
                            disabled={locked}
                            onClick={openPicker}
                            tabIndex={-1}
                        >
                            <Calendar size={16} />
                        </ActionIcon>
                    )
                }
                rightSectionPointerEvents={locked ? 'none' : 'all'}
            />
            <input
                ref={pickerRef}
                type="date"
                value={iso}
                tabIndex={-1}
                aria-hidden="true"
                disabled={locked}
                onChange={(event) => {
                    const next = event.currentTarget.value;
                    setText(isoToUk(next));
                    emitChange(onChange, next);
                }}
                style={{
                    position: 'absolute',
                    opacity: 0,
                    width: 1,
                    height: 1,
                    pointerEvents: 'none',
                    border: 0,
                    padding: 0,
                }}
            />
        </div>
    );
}
