"use client"

import type { ReactNode } from "react"
import { useEffect, useRef, useState } from "react"
import Image from "@tiptap/extension-image"
import LinkExt from "@tiptap/extension-link"
import Placeholder from "@tiptap/extension-placeholder"
import Underline from "@tiptap/extension-underline"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import {
  Bold,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  ImageIcon,
  Loader2,
  Quote,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react"

import { uploadBlogMarketingImageClient } from "@/features/admin/blog/lib/upload-blog-image-client"
import { adminInputClass } from "@/features/admin/ui"
import { cn } from "@/shared/lib/utils"

type AdminBlogRichTextEditorProps = {
  /** Form field name submitted with the parent form */
  name: string
  initialHtml: string
}

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  title: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-foreground transition-colors",
        active
          ? "border-primary/50 bg-primary/10"
          : "border-border/60 bg-background hover:bg-muted/60",
        disabled ? "pointer-events-none opacity-40" : null,
      )}
    >
      {children}
    </button>
  )
}

/**
 * TipTap-backed body field for super-admin blog posts. Syncs HTML into a hidden input for Server Actions.
 */
export function AdminBlogRichTextEditor({ name, initialHtml }: AdminBlogRichTextEditorProps) {
  const hiddenRef = useRef<HTMLInputElement>(null)
  const imageFileRef = useRef<HTMLInputElement>(null)
  const [imageBusy, setImageBusy] = useState(false)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        bulletList: { HTMLAttributes: { class: "list-disc pl-6 my-3" } },
        orderedList: { HTMLAttributes: { class: "list-decimal pl-6 my-3" } },
        link: false,
        underline: false,
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
        HTMLAttributes: {
          class: "rounded-lg max-w-full h-auto mx-auto my-4 block border border-border/50",
        },
      }),
      Underline,
      LinkExt.configure({
        autolink: true,
        openOnClick: false,
        HTMLAttributes: { class: "text-primary underline underline-offset-2" },
      }),
      Placeholder.configure({
        placeholder: "Write headings, paragraphs, lists, and quotes…",
      }),
    ],
    content: initialHtml && initialHtml.trim() ? initialHtml : "<p></p>",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: cn(
          "prose prose-sm dark:prose-invert max-w-none min-h-[280px] px-3 py-3 sm:prose-base focus:outline-none",
          "prose-headings:font-heading prose-p:leading-relaxed",
          "prose-blockquote:border-l-primary prose-blockquote:text-foreground/90",
          "prose-img:rounded-lg prose-img:border prose-img:border-border/50",
        ),
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (hiddenRef.current) hiddenRef.current.value = ed.getHTML()
    },
  })

  useEffect(() => {
    if (!editor) return
    editor.commands.setContent(
      initialHtml && initialHtml.trim() ? initialHtml : "<p></p>",
      { emitUpdate: false },
    )
    if (hiddenRef.current) hiddenRef.current.value = editor.getHTML()
  }, [editor, initialHtml])

  useEffect(() => {
    if (editor && hiddenRef.current) hiddenRef.current.value = editor.getHTML()
  }, [editor])

  if (!editor) {
    return (
      <div className={cn(adminInputClass, "min-h-[320px] animate-pulse text-sm text-muted-foreground")}>
        Loading editor…
      </div>
    )
  }

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined
    const url = window.prompt("Link URL", prev ?? "https://")
    if (url === null) return
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run()
  }

  const openImagePicker = () => imageFileRef.current?.click()

  const onImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setImageBusy(true)
    try {
      const { publicUrl } = await uploadBlogMarketingImageClient(file)
      editor.chain().focus().setImage({ src: publicUrl }).run()
      if (hiddenRef.current) hiddenRef.current.value = editor.getHTML()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Image upload failed.")
    } finally {
      setImageBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-border/60 bg-card/40 ring-1 ring-border/40">
      <input ref={hiddenRef} type="hidden" name={name} defaultValue={editor.getHTML()} />
      <div
        className={cn(
          "flex flex-wrap items-center gap-1 border-b border-border/50 bg-muted/30 px-2 py-2",
        )}
      >
        <ToolbarButton
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Heading 2"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Bullet list"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Quote"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton title="Link" onClick={setLink}>
          <LinkIcon className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton title="Insert image" disabled={imageBusy} onClick={openImagePicker}>
          {imageBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <ImageIcon className="h-3.5 w-3.5" aria-hidden />
          )}
        </ToolbarButton>
        <input
          ref={imageFileRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
          className="sr-only"
          aria-hidden
          onChange={onImageFileChange}
        />
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <ToolbarButton
          title="Undo"
          disabled={!editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          title="Redo"
          disabled={!editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="h-3.5 w-3.5" aria-hidden />
        </ToolbarButton>
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
