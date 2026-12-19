import { useState, useRef, useEffect, useCallback, Component } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Input } from "@/kenia/components/ui/input";
import { Badge } from "@/kenia/components/ui/badge";
import { ScrollArea } from "@/kenia/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/kenia/components/ui/tabs";
import {
  Send, Loader2, FileText, FileCode, Download,
  MessageSquare, FolderTree, ExternalLink, Trash2, Scale, Copy, CheckCircle2,
  Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, Heading1, Heading2,
  AlignLeft, AlignCenter, AlignRight, AlignJustify, Undo, Redo, Pilcrow, FileType
} from "lucide-react";
import { toast } from "sonner";
import {
  buildDocumentPreviewHtml,
  deliverFile,
  documentFunctionError,
  getPrimaryDocumentName,
  htmlToPlainText,
  htmlToWordDocument,
  sanitizeDocumentHtml,
} from "@/kenia/lib/document-utils";

const STORAGE_KEY = "document-builder:state";

const DOCUMENT_TYPES = [
  { value: "peticao-inicial", label: "Petição Inicial" },
  { value: "contestacao", label: "Contestação" },
  { value: "contrato", label: "Contrato" },
  { value: "procuracao", label: "Procuração" },
  { value: "parecer", label: "Parecer Jurídico" },
  { value: "recurso", label: "Recurso" },
  { value: "acordo", label: "Acordo" },
  { value: "notificacao", label: "Notificação Extrajudicial" },
  { value: "memorial", label: "Memorial de Contraditório" },
  { value: "outro", label: "Outro" },
];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    return {
      messages: Array.isArray(parsed.messages) ? parsed.messages.slice(-50) : [],
      documents: parsed.documents && typeof parsed.documents === "object" ? parsed.documents : {},
      activeDocument: typeof parsed.activeDocument === "string" ? parsed.activeDocument : "",
    };
  } catch {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    return {};
  }
}

class DocumentBuilderErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="p-6 flex flex-col items-center justify-center h-full gap-4 text-center">
          <FileText className="w-12 h-12 text-red-400" />
          <h2 className="text-lg font-semibold text-red-600">Erro no Construtor de Documentos</h2>
          <p className="text-sm text-muted-foreground max-w-md">{String(this.state.error?.message || this.state.error)}</p>
          <Button variant="outline" onClick={() => { try { localStorage.removeItem(STORAGE_KEY); } catch {} window.location.reload(); }}>
            Limpar dados e recarregar
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function DocumentBuilder() {
  const saved = loadState();
  const [messages, setMessages] = useState(saved.messages || []);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [documents, setDocuments] = useState(saved.documents || {});
  const [activeDocument, setActiveDocument] = useState(saved.activeDocument || "");
  const [mobileTab, setMobileTab] = useState("chat");
  const [docType, setDocType] = useState("peticao-inicial");
  const chatEndRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ messages, documents, activeDocument })); } catch {}
  }, [messages, documents, activeDocument]);

  useEffect(() => {
    try { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      if (activeDocument && documents[activeDocument] !== undefined) return;
      const keys = Object.keys(documents);
      if (keys.length > 0) setActiveDocument(keys[0]);
    } catch {}
  }, [documents]);

  const previewHtml = buildDocumentPreviewHtml(documents);
  const docList = Object.keys(documents);

  const send = async () => {
    if (!input.trim() || sending) return;
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setSending(true);

    try {
      const history = messages.slice(-20).map((m) => ({ role: m.role, content: m.content }));
      const selectedType = DOCUMENT_TYPES.find((d) => d.value === docType)?.label || "Petição Inicial";
      const { data, error } = await supabase.functions.invoke("document-builder", {
        body: {
          message: userMsg,
          history,
          project_files: documents,
          document_type: selectedType,
        },
      });
      if (error) throw await documentFunctionError(error);
      if (!data || typeof data !== "object") throw new Error("O serviço retornou uma resposta inválida.");
      if (data.error) throw new Error(data.error);

      const newFiles = Object.fromEntries(
        Object.entries(data.files && typeof data.files === "object" ? data.files : {})
          .filter(([, value]) => typeof value === "string" && value.trim()),
      );
      const hasDocuments = Object.keys(newFiles).length > 0;
      const aiText = String(data.response || (hasDocuments ? "Documento gerado com sucesso." : "")).trim();
      if (!aiText && !hasDocuments) throw new Error("A IA retornou uma resposta vazia.");

      if (aiText) setMessages((prev) => [...prev, { role: "assistant", content: aiText }]);

      if (hasDocuments) {
        setDocuments((prev) => ({ ...prev, ...newFiles }));
        const firstNew = getPrimaryDocumentName(newFiles) || Object.keys(newFiles)[0];
        if (firstNew) setActiveDocument(firstNew);
        setMobileTab((current) => current === "chat" && window.innerWidth < 1024 ? "editor" : current);
        toast.success("Documento criado e pronto para editar.");
      } else {
        toast.info("A IA respondeu sem alterar o documento.");
      }
    } catch (e) {
      const msg = e?.message || String(e);
      toast.error("Erro ao gerar documento: " + msg);
      setMessages((prev) => [...prev, { role: "assistant", content: "Erro ao gerar documento: " + msg }]);
    } finally {
      setSending(false);
    }
  };

  const downloadDocument = useCallback(() => {
    const primaryName = getPrimaryDocumentName(documents);
    if (!primaryName) { toast.error("Nenhum documento para baixar."); return; }
    try {
      const content = documents[primaryName];
      const isHtml = /\.html?$/i.test(primaryName);
      const blob = isHtml
        ? new Blob(["\ufeff", htmlToWordDocument(content)], { type: "application/msword;charset=utf-8" })
        : new Blob([String(content)], { type: "text/plain;charset=utf-8" });
      const filename = isHtml ? primaryName.replace(/\.html?$/i, ".doc") : "documento-juridico.txt";
      void deliverFile(blob, filename)
        .then(() => toast.success(isHtml ? "Download do Word iniciado." : "Download do texto iniciado."))
        .catch((error) => toast.error("Erro ao baixar: " + (error?.message || error)));
    } catch (e) {
      toast.error("Erro ao baixar: " + (e?.message || e));
    }
  }, [documents]);

  const openInNewTab = useCallback(() => {
    if (!previewHtml) { toast.error("Nada para visualizar."); return; }
    try {
      const w = window.open("", "_blank");
      if (!w) { toast.error("Permita abrir novas janelas para imprimir."); return; }
      w.document.write(sanitizeDocumentHtml(previewHtml));
      w.document.close();
      w.focus();
      w.print();
    } catch (e) {
      toast.error("Erro ao abrir: " + (e?.message || e));
    }
  }, [previewHtml]);

  const copyToClipboard = useCallback(async () => {
    const primaryName = getPrimaryDocumentName(documents);
    const txt = primaryName ? documents[primaryName] : "";
    if (!txt) { toast.error("Nada para copiar."); return; }
    try {
      await navigator.clipboard.writeText(txt);
      toast.success("Documento copiado!");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }, [documents]);

  const copyPlainText = useCallback(async () => {
    const primaryName = getPrimaryDocumentName(documents);
    if (!primaryName) return;
    const content = documents[primaryName];
    const txt = /\.html?$/i.test(primaryName) ? htmlToPlainText(content) : String(content);
    try {
      await navigator.clipboard.writeText(txt);
      toast.success("Texto copiado para o Word");
    } catch {
      toast.error("Não foi possível copiar o texto.");
    }
  }, [documents]);

  const clearAll = () => {
    setMessages([]);
    setDocuments({});
    setActiveDocument("");
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    toast.success("Projeto limpo");
  };

  const deleteFile = (path) => {
    setDocuments((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    if (activeDocument === path) {
      const remaining = Object.keys(documents).filter((f) => f !== path);
      setActiveDocument(remaining[0] || "");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <DocumentBuilderErrorBoundary>
      <div className="p-4 h-[calc(100dvh-4rem)] flex flex-col gap-4">
        <div className="flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <FileText className="w-5 h-5" /> Construtor de Documentos
            </h1>
            <p className="text-xs text-muted-foreground">
              Descreva o documento jurídico que deseja e a IA gera para você.
            </p>
          </div>
          <div className="flex gap-2">
            {docList.length > 0 && (
              <>
                <Button size="sm" variant="outline" onClick={copyToClipboard}>
                  <Copy className="w-3 h-3 mr-1" /> Copiar
                </Button>
                <Button size="sm" variant="outline" onClick={openInNewTab}>
                  <ExternalLink className="w-3 h-3 mr-1" /> Imprimir
                </Button>
                <Button size="sm" variant="outline" onClick={downloadDocument}>
                  <Download className="w-3 h-3 mr-1" /> Word (.doc)
                </Button>
                <Button size="sm" variant="outline" onClick={copyPlainText}>
                  <FileType className="w-3 h-3 mr-1" /> Copiar Texto
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" onClick={clearAll}>
              <Trash2 className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 hidden lg:grid lg:grid-cols-[1fr_1.2fr] gap-3">
          <ChatPanel
            messages={messages}
            input={input}
            setInput={setInput}
            sending={sending}
            send={send}
            handleKeyDown={handleKeyDown}
            chatEndRef={chatEndRef}
            docType={docType}
            setDocType={setDocType}
          />
          <DocumentPanel documents={documents} setDocuments={setDocuments} activeDocument={activeDocument} setActiveDocument={setActiveDocument} deleteFile={deleteFile} />
        </div>

        <div className="flex-1 min-h-0 lg:hidden">
          <Tabs value={mobileTab} onValueChange={setMobileTab} className="h-full flex flex-col">
            <TabsList className="shrink-0">
              <TabsTrigger value="chat"><MessageSquare className="w-3 h-3 mr-1" /> Chat</TabsTrigger>
              <TabsTrigger value="editor"><FileCode className="w-3 h-3 mr-1" /> Documento</TabsTrigger>
            </TabsList>
            <TabsContent value="chat" className="flex-1 min-h-0 mt-2">
              <ChatPanel
                messages={messages}
                input={input}
                setInput={setInput}
                sending={sending}
                send={send}
                handleKeyDown={handleKeyDown}
                chatEndRef={chatEndRef}
                docType={docType}
                setDocType={setDocType}
                fullHeight
              />
            </TabsContent>
            <TabsContent value="editor" className="flex-1 min-h-0 mt-2">
              <DocumentPanel documents={documents} setDocuments={setDocuments} activeDocument={activeDocument} setActiveDocument={setActiveDocument} deleteFile={deleteFile} fullHeight />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </DocumentBuilderErrorBoundary>
  );
}

function ChatPanel({ messages, input, setInput, sending, send, handleKeyDown, chatEndRef, docType, setDocType, fullHeight }) {
  return (
    <Card className={`flex flex-col ${fullHeight ? "h-full" : ""}`}>
      <div className="px-3 py-2 border-b flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-gold-600" />
        <span className="text-xs font-medium">Chat com IA</span>
      </div>
      <ScrollArea className="flex-1 p-3">
        {messages.length === 0 && (
          <div className="text-center text-muted-foreground text-sm py-8">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p>Descreva o documento jurídico que deseja criar.</p>
            <p className="text-xs mt-1">Ex: "Crie uma petição inicial para ação de indenização por danos morais"</p>
          </div>
        )}
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`text-sm ${m.role === "user" ? "text-right" : ""}`}>
              <div className={`inline-block max-w-[90%] rounded-lg px-3 py-2 ${
                m.role === "user" ? "bg-gold-100 text-gold-900" : "bg-muted text-foreground"
              }`}>
                <div className="whitespace-pre-wrap break-words text-xs leading-relaxed">{m.content}</div>
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Gerando documento...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </ScrollArea>
      <div className="p-3 border-t space-y-2">
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
          className="w-full text-xs border border-nude-200 rounded-md px-2 py-1.5 bg-white text-nude-800 focus:outline-none focus:ring-2 focus:ring-gold-300"
        >
          {DOCUMENT_TYPES.map((dt) => (
            <option key={dt.value} value={dt.value}>{dt.label}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <Input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder="Descreva o documento..." disabled={sending} />
          <Button size="sm" onClick={send} disabled={sending || !input.trim()}>
            <Send className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function RichTextToolbar({ editor }) {
  if (!editor) return null;
  const btn = (active, onClick, icon, title) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded hover:bg-nude-200 transition-colors ${active ? "bg-nude-200 text-nude-900" : "text-nude-500"}`}
    >
      {icon}
    </button>
  );
  const btnGroup = (children) => <div className="flex items-center gap-0.5 px-1 border-r border-nude-200 last:border-r-0">{children}</div>;
  return (
    <div className="flex items-center gap-0.5 px-2 py-1.5 border-b bg-white flex-wrap shrink-0 sticky top-0 z-10">
      {btnGroup([
        btn(editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), <Bold className="w-3.5 h-3.5" />, "Negrito"),
        btn(editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), <Italic className="w-3.5 h-3.5" />, "Itálico"),
        btn(editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run(), <UnderlineIcon className="w-3.5 h-3.5" />, "Sublinhado"),
      ])}
      {btnGroup([
        btn(editor.isActive("heading", { level: 1 }), () => editor.chain().focus().toggleHeading({ level: 1 }).run(), <Heading1 className="w-3.5 h-3.5" />, "Título 1"),
        btn(editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), <Heading2 className="w-3.5 h-3.5" />, "Título 2"),
        btn(editor.isActive("paragraph"), () => editor.chain().focus().setParagraph().run(), <Pilcrow className="w-3.5 h-3.5" />, "Parágrafo"),
      ])}
      {btnGroup([
        btn(editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), <List className="w-3.5 h-3.5" />, "Lista"),
        btn(editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), <ListOrdered className="w-3.5 h-3.5" />, "Lista numerada"),
      ])}
      {btnGroup([
        btn(editor.isActive({ textAlign: "left" }), () => editor.chain().focus().setTextAlign("left").run(), <AlignLeft className="w-3.5 h-3.5" />, "Alinhar à esquerda"),
        btn(editor.isActive({ textAlign: "center" }), () => editor.chain().focus().setTextAlign("center").run(), <AlignCenter className="w-3.5 h-3.5" />, "Centralizar"),
        btn(editor.isActive({ textAlign: "right" }), () => editor.chain().focus().setTextAlign("right").run(), <AlignRight className="w-3.5 h-3.5" />, "Alinhar à direita"),
        btn(editor.isActive({ textAlign: "justify" }), () => editor.chain().focus().setTextAlign("justify").run(), <AlignJustify className="w-3.5 h-3.5" />, "Justificar"),
      ])}
      {btnGroup([
        btn(false, () => editor.chain().focus().undo().run(), <Undo className="w-3.5 h-3.5" />, "Desfazer"),
        btn(false, () => editor.chain().focus().redo().run(), <Redo className="w-3.5 h-3.5" />, "Refazer"),
      ])}
    </div>
  );
}

function DocumentPanel({ documents, setDocuments, activeDocument, setActiveDocument, deleteFile, fullHeight }) {
  const docList = Object.keys(documents);
  const content = documents[activeDocument] || "";
  const isHtml = activeDocument?.endsWith(".html");

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "Comece a digitar ou cole o conteúdo aqui..." }),
    ],
    content: "",
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none min-h-full px-4 py-3 text-sm leading-relaxed",
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (!activeDocument) return;
      const html = ed.getHTML();
      setDocuments((prev) => ({ ...prev, [activeDocument]: html }));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const nextContent = isHtml ? String(content || "").trim() : "<p></p>";
    if (editor.getHTML().trim() !== nextContent) {
      editor.commands.setContent(nextContent || "<p></p>", { emitUpdate: false });
    }
  }, [editor, activeDocument, content, isHtml]);

  useEffect(() => {
    if (!editor) return;
    const isEditable = isHtml;
    editor.setEditable(isEditable);
  }, [isHtml, editor]);

  return (
    <Card className={`flex flex-col ${fullHeight ? "h-full" : ""}`}>
      <div className="px-3 py-2 border-b flex items-center gap-2">
        <FolderTree className="w-4 h-4 text-gold-600" />
        <span className="text-xs font-medium">Arquivos do Documento</span>
        <Badge variant="secondary" className="ml-auto text-[10px]">{docList.length}</Badge>
      </div>
      {docList.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-xs">
          <div className="text-center">
            <Scale className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p>Nenhum documento gerado ainda.</p>
            <p className="text-xs mt-1">Use o chat para descrever o documento.</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="flex gap-1 px-2 py-1.5 border-b overflow-x-auto shrink-0">
            {docList.map((path) => (
              <button
                key={path}
                onClick={() => setActiveDocument(path)}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] whitespace-nowrap transition-colors ${
                  activeDocument === path
                    ? "bg-gold-100 text-gold-700 font-medium"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <FileText className="w-3 h-3" />
                {path}
                <span
                  onClick={(e) => { e.stopPropagation(); deleteFile(path); }}
                  className="ml-1 text-muted-foreground hover:text-red-500 cursor-pointer"
                >
                  x
                </span>
              </button>
            ))}
          </div>
          {isHtml ? (
            <>
              <RichTextToolbar editor={editor} />
              <div className="flex-1 min-h-0 grid grid-rows-[1fr_1fr] divide-y divide-nude-100">
                <div className="min-h-0 overflow-auto bg-white">
                  <EditorContent editor={editor} className="h-full" />
                </div>
                <div className="min-h-0 bg-white">
                  <iframe
                    srcDoc={sanitizeDocumentHtml(buildDocumentPreviewHtml({ [activeDocument]: content }))}
                    className="w-full h-full border-0"
                    sandbox=""
                    title="Pré-visualização embutida"
                  />
                </div>
              </div>
            </>
          ) : (
            <pre className="flex-1 min-h-0 overflow-auto p-3 text-[11px] leading-relaxed font-mono text-foreground whitespace-pre-wrap break-words">
              {content}
            </pre>
          )}
        </div>
      )}
    </Card>
  );
}
