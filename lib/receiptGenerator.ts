import jsPDF from 'jspdf';
import { isSameDayRate, rateLabel, type RateType } from './bookingUtils';

export interface ReceiptData {
  bookingId: number;
  invoiceNumber: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  roomNumber: string;
  roomType: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfNights: number;
  pricePerNight: number;
  totalAmount: number;
  paymentStatus: string;
  bookingStatus: string;
  hotelName?: string;
  hotelAddress?: string;
  hotelPhone?: string;
  hotelEmail?: string;
  issueDate?: string;
  rateType?: RateType | string;
  numberOfGuests?: number;
}

const GOLD: [number, number, number] = [201, 144, 26];
const FOREST: [number, number, number] = [26, 71, 42];
const INK: [number, number, number] = [33, 37, 41];
const MUTED: [number, number, number] = [110, 116, 122];
const RULE: [number, number, number] = [226, 226, 226];

const naira = (value: number) =>
  `NGN ${Number(value || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const generateReceiptPDF = async (data: ReceiptData) => {
  try {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 18;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const hotelName = data.hotelName || 'Kelvina Hotel';
    const hotelAddress = data.hotelAddress || 'Port Harcourt, Nigeria';

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...FOREST);
    doc.text(hotelName, margin, y + 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    let metaY = y + 10;
    doc.text(hotelAddress, margin, metaY);
    if (data.hotelPhone) {
      metaY += 4;
      doc.text(data.hotelPhone, margin, metaY);
    }
    if (data.hotelEmail) {
      metaY += 4;
      doc.text(data.hotelEmail, margin, metaY);
    }

    // Status pill (right aligned)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...GOLD);
    doc.text('BOOKING RECEIPT', pageWidth - margin, y + 4, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(`Issued ${data.issueDate || new Date().toLocaleDateString()}`, pageWidth - margin, y + 10, { align: 'right' });

    y = Math.max(metaY, y + 10) + 4;
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageWidth - margin, y);
    y += 9;

    // Booking reference band
    doc.setFillColor(250, 246, 236);
    doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('BOOKING REFERENCE', margin + 5, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...FOREST);
    doc.text(String(data.invoiceNumber), margin + 5, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    doc.text(`Status: ${data.bookingStatus}`, pageWidth - margin - 5, y + 7, { align: 'right' });
    doc.text(`Payment: ${data.paymentStatus}`, pageWidth - margin - 5, y + 12.5, { align: 'right' });
    y += 28;

    const sectionTitle = (title: string) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...FOREST);
      doc.text(title.toUpperCase(), margin, y);
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.3);
      doc.line(margin, y + 2, pageWidth - margin, y + 2);
      y += 8;
    };

    const row = (label: string, value: string, labelX = margin, valueX = margin + 45) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...MUTED);
      doc.text(label, labelX, y);
      doc.setTextColor(...INK);
      doc.text(value, valueX, y);
      y += 6;
    };

    // Two-column guest / room block
    const colGap = contentWidth / 2;
    const leftX = margin;
    const rightX = margin + colGap + 6;

    sectionTitle('Guest information');
    const guestStartY = y;
    row('Name', data.guestName, leftX, leftX + 26);
    row('Email', data.guestEmail, leftX, leftX + 26);
    row('Phone', data.guestPhone, leftX, leftX + 26);
    const guestEndY = y;

    y = guestStartY;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...FOREST);
    doc.text('ROOM INFORMATION', rightX, y - 6);
    const rate = (data.rateType as RateType) || 'NIGHT';
    const sameDayStay = data.rateType ? isSameDayRate(rate) : data.numberOfNights === 0;
    const stayText = sameDayStay
      ? rateLabel(rate === 'NIGHT' ? 'HALF_DAY' : rate)
      : `${data.numberOfNights} night${data.numberOfNights === 1 ? '' : 's'}`;
    const rateText = sameDayStay
      ? `${naira(data.pricePerNight)} · ${rateLabel(rate).toLowerCase()}`
      : `${naira(data.pricePerNight)} / night`;
    row('Room', `${data.roomNumber} · ${data.roomType}`, rightX, rightX + 26);
    row('Rate', rateText, rightX, rightX + 26);
    row('Stay', stayText, rightX, rightX + 26);
    if (data.numberOfGuests) row('Guests', String(data.numberOfGuests), rightX, rightX + 26);
    y = Math.max(guestEndY, y) + 4;

    sectionTitle('Stay dates');
    row('Check-in', `${data.checkInDate} · from 18:00 (6pm)`, leftX, leftX + 26);
    row('Check-out', sameDayStay ? `${data.checkOutDate} · by 12:00 noon` : `${data.checkOutDate} · by 12:00 noon the following day`, leftX, leftX + 26);
    y += 2;

    // Total
    doc.setFillColor(...FOREST);
    doc.roundedRect(margin, y, contentWidth, 20, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(235, 235, 235);
    doc.text('TOTAL (VAT INCLUDED)', margin + 6, y + 7.5);
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text(naira(data.totalAmount), pageWidth - margin - 6, y + 13.5, { align: 'right' });
    y += 30;

    // Footer
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Thank you for choosing ${hotelName}.`, margin, y);
    doc.text('This receipt is valid only with the original booking confirmation.', margin, y + 4.5);
    doc.text(`Reference ${data.invoiceNumber} · Booking #${data.bookingId}`, margin, y + 9);

    const filename = `kelvina-receipt-${data.invoiceNumber || data.bookingId}.pdf`;
    doc.save(filename);

    return { success: true, filename };
  } catch (error: any) {
    console.error('Error generating PDF:', error);
    return { success: false, error: error.message };
  }
};

export const downloadReceiptAsText = (data: ReceiptData) => {
  try {
    const text = `
${data.hotelName || 'Kelvina Hotel'}
${data.hotelAddress || 'Port Harcourt, Nigeria'}
${data.hotelPhone || ''}

═══════════════════════════════════════════════════════════════════════
                            BOOKING RECEIPT
═══════════════════════════════════════════════════════════════════════

Date: ${data.issueDate || new Date().toLocaleDateString()}

─────────────────────────────────────────────────────────────────────
BOOKING DETAILS
─────────────────────────────────────────────────────────────────────
Reference:         ${data.invoiceNumber}
Booking #:         ${data.bookingId}
Booking Status:    ${data.bookingStatus}
Payment Status:    ${data.paymentStatus}

─────────────────────────────────────────────────────────────────────
GUEST INFORMATION
─────────────────────────────────────────────────────────────────────
Name:              ${data.guestName}
Email:             ${data.guestEmail}
Phone:             ${data.guestPhone}

─────────────────────────────────────────────────────────────────────
ROOM INFORMATION
─────────────────────────────────────────────────────────────────────
Room Number:       ${data.roomNumber}
Room Type:         ${data.roomType}
Price per Night:   ${naira(data.pricePerNight)}

─────────────────────────────────────────────────────────────────────
STAY DATES
─────────────────────────────────────────────────────────────────────
Check-in Date:     ${data.checkInDate}
Check-out Date:    ${data.checkOutDate}
Number of Nights:  ${data.numberOfNights}

═══════════════════════════════════════════════════════════════════════
                        TOTAL (VAT INCLUDED)
                          ${naira(data.totalAmount)}
═══════════════════════════════════════════════════════════════════════

Thank you for choosing ${data.hotelName || 'Kelvina Hotel'}.
This receipt is valid only with the original booking confirmation.
    `;

    const blob = new Blob([text], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kelvina-receipt-${data.invoiceNumber || data.bookingId}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    return { success: true };
  } catch (error: any) {
    console.error('Error downloading text receipt:', error);
    return { success: false, error: error.message };
  }
};
