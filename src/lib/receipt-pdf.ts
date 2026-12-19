import { jsPDF } from "jspdf";
import { formatPrice, getPaymentMethodLabel } from "@/lib/utils";

export interface ReceiptBusiness {
  name: string;
  logo?: string | null;
  address?: string | null;
  phone?: string | null;
  cuit?: string | null;
}

// Los montos llegan como número, pero el tipo de Prisma los declara como Decimal
type Money = number | string | { toString(): string };
type Rgb = readonly [number, number, number];

export interface ReceiptSale {
  saleNumber: string;
  createdAt: string | Date;
  totalAmount: Money;
  discountPercentage?: number | null;
  discountAmount?: Money | null;
  paymentMethod?: string | null;
  isPaid?: boolean;
  customer?: { name: string; dni?: string | null } | null;
  items?: {
    quantity: number;
    unitPrice: Money;
    totalPrice: Money;
    product?: { name?: string | null; brand?: string | null } | null;
  }[];
  salePromotions?: {
    name: string;
    quantity: number;
    salePrice: Money;
    totalPrice: Money;
    items?: { quantity: number; product?: { name?: string | null } | null }[];
  }[];
}

// Ticket de 80mm de ancho; el alto se calcula según el contenido
const PAGE_WIDTH = 80;
const MARGIN = 6;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LOGO_SIZE = 18;
const WINE: Rgb = [123, 31, 58];
const MUTED: Rgb = [120, 113, 108];
const TEXT: Rgb = [28, 25, 23];

// Las fuentes estándar de PDF no tienen los espacios finos que usa Intl
function price(amount: Money) {
  return formatPrice(Number(amount)).replace(/[  ]/g, " ");
}

function formatDate(value: string | Date) {
  return new Date(value)
    .toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(/[  ]/g, " ");
}

export function receiptFileName(sale: Pick<ReceiptSale, "saleNumber">) {
  return `comprobante-${sale.saleNumber}.pdf`;
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d")?.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawReceipt(
  doc: jsPDF,
  sale: ReceiptSale,
  business: ReceiptBusiness,
  logo: string | null
): number {
  let y = MARGIN;
  const center = PAGE_WIDTH / 2;
  const right = PAGE_WIDTH - MARGIN;

  const setText = (size: number, style: "normal" | "bold" = "normal", color: Rgb = TEXT) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
  };
  // Alto de una línea en mm para el tamaño de fuente actual
  const lineHeight = () => doc.getFontSize() * 0.3528 * 1.35;

  const centered = (text: string) => {
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH) as string[];
    for (const line of lines) {
      y += lineHeight();
      doc.text(line, center, y, { align: "center" });
    }
  };

  const leftRight = (left: string, rightText: string) => {
    const rightWidth = doc.getTextWidth(rightText) + 2;
    const lines = doc.splitTextToSize(left, CONTENT_WIDTH - rightWidth) as string[];
    y += lineHeight();
    doc.text(rightText, right, y, { align: "right" });
    lines.forEach((line, i) => {
      if (i > 0) y += lineHeight();
      doc.text(line, MARGIN, y);
    });
  };

  const wrapped = (text: string, indent = 0) => {
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH - indent) as string[];
    for (const line of lines) {
      y += lineHeight();
      doc.text(line, MARGIN + indent, y);
    }
  };

  const divider = () => {
    y += 3;
    doc.setDrawColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(MARGIN, y, right, y);
    doc.setLineDashPattern([], 0);
    y += 1;
  };

  // Encabezado del local
  if (logo) {
    doc.addImage(logo, "PNG", center - LOGO_SIZE / 2, y, LOGO_SIZE, LOGO_SIZE);
    y += LOGO_SIZE + 1;
  }
  setText(13, "bold", WINE);
  centered(business.name);
  setText(8, "normal", MUTED);
  if (business.address) centered(business.address);
  if (business.phone) centered(`Tel: ${business.phone}`);
  if (business.cuit) centered(`CUIT: ${business.cuit}`);

  divider();

  // Datos de la venta
  setText(10, "bold");
  centered("COMPROBANTE DE COMPRA");
  setText(8);
  centered(`N° ${sale.saleNumber}`);
  centered(formatDate(sale.createdAt));
  if (sale.customer) {
    y += 1;
    centered(`Cliente: ${sale.customer.name}`);
    if (sale.customer.dni) centered(`DNI: ${sale.customer.dni}`);
  }

  divider();

  // Productos
  for (const item of sale.items || []) {
    const name = item.product?.name || "Producto";
    setText(9, "bold");
    wrapped(name);
    // La marca no se repite si ya forma parte del nombre (p. ej. "Stella Artois")
    if (item.product?.brand && !name.toLowerCase().includes(item.product.brand.toLowerCase())) {
      setText(7.5, "normal", MUTED);
      wrapped(item.product.brand);
    }
    setText(8.5);
    leftRight(`${item.quantity} x ${price(item.unitPrice)}`, price(item.totalPrice));
    y += 1.5;
  }

  // Promos con su composición
  for (const promo of sale.salePromotions || []) {
    setText(9, "bold", WINE);
    wrapped(`Promo: ${promo.name}`);
    setText(7.5, "normal", MUTED);
    for (const promoItem of promo.items || []) {
      wrapped(`• ${promoItem.quantity} x ${promoItem.product?.name || "Producto"}`, 2);
    }
    setText(8.5);
    leftRight(`${promo.quantity} x ${price(promo.salePrice)}`, price(promo.totalPrice));
    y += 1.5;
  }

  divider();

  // Totales
  const total = Number(sale.totalAmount);
  const discount = Number(sale.discountAmount || 0);
  if (discount > 0) {
    setText(8.5);
    leftRight("Subtotal", price(total + discount));
    leftRight(`Descuento (${sale.discountPercentage || 0}%)`, `-${price(discount)}`);
    y += 1;
  }
  setText(12, "bold");
  leftRight("TOTAL", price(total));

  y += 1.5;
  setText(8);
  leftRight("Forma de pago", getPaymentMethodLabel(sale.paymentMethod));
  if (sale.isPaid === false) {
    setText(8, "bold", WINE);
    centered("Cuenta corriente - pendiente de pago");
  }

  divider();

  setText(9, "bold");
  centered("¡Gracias por su compra!");
  setText(7, "normal", MUTED);
  centered("Comprobante no válido como factura");

  return y + MARGIN;
}

export async function generateReceiptPdf(sale: ReceiptSale, business: ReceiptBusiness) {
  const logo = business.logo ? await loadImageAsDataUrl(business.logo) : null;

  // Primera pasada para medir el alto; la segunda dibuja en una página a medida
  const measure = new jsPDF({ unit: "mm", format: [PAGE_WIDTH, 1000] });
  const height = drawReceipt(measure, sale, business, logo);

  // jsPDF gira la página si el alto es menor que el ancho
  const doc = new jsPDF({ unit: "mm", format: [PAGE_WIDTH, Math.max(height, PAGE_WIDTH + 1)] });
  doc.setProperties({ title: `Comprobante ${sale.saleNumber}`, author: business.name });
  drawReceipt(doc, sale, business, logo);
  return doc;
}
