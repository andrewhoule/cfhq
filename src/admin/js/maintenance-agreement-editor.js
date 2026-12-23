import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

export const defaultAgreementTerms = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Summary' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Ongoing Maintenance Agreement for continuing support of the client website.' }],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Type of Work' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'This contract covers the following types of work...' }],
    },
    {
      type: 'bulletList',
      content: ['Design', 'Website Development', 'Website Consultation'].map((text) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      })),
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Work/projects that fall outside of the preceding scope can be discussed on an as-needed basis.' }],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Hourly Rate' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'All work for this website will be billed at an hourly rate of $90 per hour, and invoiced at the end of each month. If it’s likely the time accrued will go more than 10 hours in a month, Craft and Function agrees to discuss before work continues.' },
      ],
    },
  ],
};

const commandMap = {
  bold: (editor) => editor.chain().focus().toggleBold().run(),
  italic: (editor) => editor.chain().focus().toggleItalic().run(),
  heading: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  bulletList: (editor) => editor.chain().focus().toggleBulletList().run(),
  orderedList: (editor) => editor.chain().focus().toggleOrderedList().run(),
};

export function createMaintenanceAgreementEditor(element, toolbar, onUpdate, content = defaultAgreementTerms) {
  const buttons = [...toolbar.querySelectorAll('[data-agreement-editor-action]')];
  const editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        heading: { levels: [2] },
        horizontalRule: false,
        strike: false,
      }),
    ],
    content,
    injectCSS: false,
    editorProps: {
      attributes: {
        class: 'min-h-64 outline-none focus:outline-none',
        'aria-label': 'Editable agreement terms',
      },
    },
    onUpdate: ({ editor: instance }) => onUpdate(instance.getJSON()),
  });

  const updateButtons = () => {
    for (const button of buttons) {
      const { agreementEditorAction: action } = button.dataset;
      const active = action === 'bold' || action === 'italic'
        ? editor.isActive(action)
        : action === 'heading'
          ? editor.isActive('heading', { level: 2 })
          : action === 'bulletList'
            ? editor.isActive('bulletList')
            : action === 'orderedList'
              ? editor.isActive('orderedList')
              : false;
      button.setAttribute('aria-pressed', String(active));
    }
  };

  toolbar.addEventListener('mousedown', (event) => {
    if (event.target.closest('[data-agreement-editor-action]')) event.preventDefault();
  });
  toolbar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-agreement-editor-action]');
    if (!button) return;
    commandMap[button.dataset.agreementEditorAction]?.(editor);
    updateButtons();
  });
  editor.on('selectionUpdate', updateButtons);
  editor.on('transaction', updateButtons);
  updateButtons();

  return editor;
}
