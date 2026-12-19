/* ──────────────────────────────────────────── */
/* SITE IMAGES VIEW — Imagens do Site Kênia Garcia */
/* ──────────────────────────────────────────── */
import { useState, useEffect } from "react";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Badge } from "@/kenia/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/kenia/components/ui/dialog";
import { Image, Download, ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";

// Arquivos públicos são servidos por URL, não importados como módulos.
const imageModules = Object.fromEntries(
  ["logo-kg.png", "dra-kenia-enhanced.jpg", "dra-kenia-about.jpg"].map((file) => {
    const url = `${import.meta.env.BASE_URL}images/kenia-garcia/${file}`;
    return [url, url];
  })
);

const CATEGORY_MAP = {
  "logo": { category: "branding", label: "Marca", icon: "🎨", bg: "bg-gold-100", text: "text-gold-700", border: "border-gold-200" },
  "dra-kenia": { category: "team", label: "Equipe", icon: "👤", bg: "bg-blue-100", text: "text-blue-700", border: "border-blue-200" },
};

const buildSiteImages = () => {
  const images = [];
  for (const [path, module] of Object.entries(imageModules)) {
    const fileName = path.split("/").pop() || "";
    const id = fileName.replace(/\.[^.]+$/, "");
    let title = id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    let categoryInfo = CATEGORY_MAP["logo"];
    if (id.startsWith("dra-kenia")) categoryInfo = CATEGORY_MAP["dra-kenia"];
    else if (id.startsWith("logo")) categoryInfo = CATEGORY_MAP["logo"];
    images.push({
      id,
      title,
      src: module,
      description: `Imagem do site: ${title}`,
      category: categoryInfo.category,
      categoryInfo,
    });
  }
  return images;
};

export default function SiteImagesView() {
  const [siteImages, setSiteImages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSiteImages(buildSiteImages());
    setLoading(false);
  }, []);

  const [selectedImage, setSelectedImage] = useState(null);

  const downloadImage = (src, name) => {
    const a = document.createElement("a");
    a.href = src;
    a.download = name;
    a.click();
  };

  const getCategoryColor = (category) => {
    switch (category) {
      case "branding":
        return { bg: "bg-gold-100", text: "text-gold-700", border: "border-gold-200", icon: "🎨" };
      case "team":
        return { bg: "bg-blue-100", text: "text-blue-700", border: "border-blue-200", icon: "👤" };
      default:
        return { bg: "bg-nude-100", text: "text-nude-700", border: "border-nude-200", icon: "📷" };
    }
  };

  return (
    <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
      <div className="w-full">
        <div className="mb-6">
          <div className="overline text-gold-600">Assets</div>
          <h1 className="font-serif text-2xl text-nude-900 mt-1 flex items-center gap-2">
            <Image className="w-6 h-6 text-gold-600" /> Imagens do Site — Kênia Garcia Advocacia
          </h1>
          <p className="text-sm text-nude-500 mt-1">
            {siteImages.length} imagem(ns) do site oficial · Armazenadas localmente em <code className="text-xs bg-nude-100 px-1.5 py-0.5 rounded font-mono">/public/images/kenia-garcia/</code>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {siteImages.map((img) => {
            const cat = getCategoryColor(img.category);
            return (
              <Card
                key={img.id}
                className="border-nude-200 overflow-hidden transition-all hover:shadow-md hover:border-gold-300 cursor-pointer group"
                onClick={() => setSelectedImage(img)}
              >
                <div className="aspect-[4/3] bg-nude-100 relative overflow-hidden">
                  <img
                    src={img.src}
                    alt={img.title}
                    className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute top-2 right-2">
                    <Badge className={`text-[10px] ${cat.bg} ${cat.text} border ${cat.border}`}>
                      {cat.icon} {img.category === "branding" ? "Marca" : "Equipe"}
                    </Badge>
                  </div>
                </div>
                <div className="p-3">
                  <div className="font-medium text-sm text-nude-900 truncate">{img.title}</div>
                  <div className="text-[11px] text-nude-500 mt-1 line-clamp-2">{img.description}</div>
                  <div className="flex items-center gap-2 mt-2 text-[10px] text-nude-400">
                    <span>Local</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Detail Modal */}
        {selectedImage && (
          <Dialog open={!!selectedImage} onOpenChange={() => setSelectedImage(null)}>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Image className="w-5 h-5 text-gold-600" />
                  {selectedImage.title}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                <div className="rounded-md overflow-hidden border border-nude-200">
                  <img
                    src={selectedImage.src}
                    alt={selectedImage.title}
                    className="w-full object-contain max-h-[50vh]"
                  />
                </div>

                <div className="bg-nude-50 border border-nude-200 rounded-md p-3">
                  <div className="text-xs font-semibold text-nude-700 mb-1">Descrição</div>
                  <div className="text-xs text-nude-600">{selectedImage.description}</div>
                </div>

                <div className="flex items-center gap-3 text-xs text-nude-500">
                  <Badge className={`text-[10px] ${
                    selectedImage.category === "branding"
                      ? "bg-gold-100 text-gold-700"
                      : "bg-blue-100 text-blue-700"
                  }`}>
                    {selectedImage.category === "branding" ? "Marca" : "Equipe"}
                  </Badge>
                  <span>Caminho: <code className="font-mono text-nude-700">{selectedImage.src}</code></span>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => downloadImage(selectedImage.src, selectedImage.id + ".png")}
                  >
                    <Download className="w-3.5 h-3.5" /> Baixar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      navigator.clipboard.writeText(window.location.origin + selectedImage.src);
                      toast.success("URL copiada!");
                    }}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Copiar URL
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}