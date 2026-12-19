"use client";

import { useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  generateReceiptPdf,
  receiptFileName,
  type ReceiptBusiness,
  type ReceiptSale,
} from "@/lib/receipt-pdf";

interface ReceiptActionsProps {
  sale: ReceiptSale;
  business: ReceiptBusiness;
  className?: string;
}

// Compartir archivos (menú nativo con WhatsApp) solo existe en celulares y tablets
function canShareFiles() {
  if (typeof navigator === "undefined" || !navigator.canShare) return false;
  const probe = new File([""], "comprobante.pdf", { type: "application/pdf" });
  return navigator.canShare({ files: [probe] });
}

export function ReceiptActions({ sale, business, className }: ReceiptActionsProps) {
  const [loading, setLoading] = useState<"share" | "download" | null>(null);
  const fileName = receiptFileName(sale);
  const shareText = `Comprobante de compra ${sale.saleNumber} - ${business.name}`;

  async function handleDownload() {
    setLoading("download");
    try {
      const doc = await generateReceiptPdf(sale, business);
      doc.save(fileName);
      toast.success("Comprobante descargado");
    } catch {
      toast.error("No se pudo generar el comprobante");
    } finally {
      setLoading(null);
    }
  }

  async function handleShare() {
    // Sin menú de compartir (compu): WhatsApp Web se abre en el mismo clic para que
    // el navegador no lo bloquee, y el PDF se descarga para adjuntarlo a mano
    if (!canShareFiles()) {
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
      setLoading("share");
      try {
        const doc = await generateReceiptPdf(sale, business);
        doc.save(fileName);
        toast.info("Descargamos el comprobante: adjuntalo en el chat de WhatsApp");
      } catch {
        toast.error("No se pudo generar el comprobante");
      } finally {
        setLoading(null);
      }
      return;
    }

    setLoading("share");
    try {
      const doc = await generateReceiptPdf(sale, business);
      const file = new File([doc.output("blob")], fileName, { type: "application/pdf" });
      try {
        await navigator.share({ files: [file], title: shareText, text: shareText });
      } catch (error) {
        // El usuario cerró el menú de compartir
        if (error instanceof DOMException && error.name === "AbortError") return;
        doc.save(fileName);
        toast.info("No se pudo abrir el menú de compartir: descargamos el comprobante");
      }
    } catch {
      toast.error("No se pudo generar el comprobante");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className={cn("flex flex-col sm:flex-row gap-2", className)}>
      <Button
        type="button"
        onClick={handleShare}
        disabled={loading !== null}
        className="gap-2 bg-[#25D366] hover:bg-[#1ebe5b] text-white"
      >
        {loading === "share" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Share2 className="h-4 w-4" />
        )}
        Compartir por WhatsApp
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={handleDownload}
        disabled={loading !== null}
        className="gap-2"
      >
        {loading === "download" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        Descargar comprobante
      </Button>
    </div>
  );
}

export function ReceiptDialog({
  sale,
  business,
  open,
  onOpenChange,
}: {
  sale: ReceiptSale | null;
  business: ReceiptBusiness;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading">Comprobante de compra</DialogTitle>
          <DialogDescription>
            {sale ? `Venta ${sale.saleNumber}. ` : ""}Compartilo por WhatsApp o descargalo en PDF.
          </DialogDescription>
        </DialogHeader>
        {sale && <ReceiptActions sale={sale} business={business} className="sm:flex-col" />}
      </DialogContent>
    </Dialog>
  );
}
