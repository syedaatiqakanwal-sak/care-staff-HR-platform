import { renderAsync } from 'docx-preview';

declare global {
    var renderInhouseDocx: (blob: Blob, element: HTMLElement) => Promise<void>;
}

globalThis.renderInhouseDocx = (blob: Blob, element: HTMLElement) =>
    renderAsync(blob, element, null as unknown as HTMLElement | undefined, {
        className: 'docx-view',
        inWrapper: true,
        breakPages: true,
        ignoreWidth: false,
        ignoreHeight: false,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
    });
