// Merged pdf_utils.js (Code 1 + Code 2)
// Combines:
// - Logo + Title support
// - Auto column width measurement
// - Dynamic row height
// - Wrapped text
// - Clean page-break logic BEFORE row drawing
// - Redraw header on new page
// - Express response streaming

const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function getTextHeight(doc, text, width) {
    return doc.heightOfString(String(text), {
        width,
        align: "left"
    });
}


function drawRow(doc, row, colWidths, startX, startY, padding) {
    if (!row || row.length === 0) return 0;
    
    const heights = row.map((cell, i) => {
        const usableWidth = colWidths[i] - padding * 2;
        return getTextHeight(doc, String(cell), usableWidth) + padding * 2;
    });

    const rowHeight = Math.max(...heights);

    let x = startX;
    row.forEach((cell, i) => {
        const w = colWidths[i];
        const textX = x + padding;
        const textY = startY + padding;
        const textWidth = w - padding * 2;

        // border
        doc.rect(x, startY, w, rowHeight).stroke();

        // text
        doc.text(String(cell), textX, textY, {
            width: textWidth,
            align: "left",
        });

        x += w;
    });

    return rowHeight;
}

function generatePDF(res, title, tableData) {
    return new Promise((resolve, reject) => {
        try {
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader("Content-Disposition", `inline; filename="${title}.pdf"`);

            const doc = new PDFDocument({ margin: 30 });
            doc.pipe(res);

            const padding = 5;

            // ------------------------------------------------------------------
            // HEADER WITH LOGOS + TITLE
            // ------------------------------------------------------------------
            const leftLogo = path.join(__dirname, "assets", "logo_left.png");
            const rightLogo = path.join(__dirname, "assets", "logo_right.png");

            const headerY = 20;
            if (fs.existsSync(leftLogo)) doc.image(leftLogo, 40, headerY, { width: 60 });
            if (fs.existsSync(rightLogo)) doc.image(rightLogo, doc.page.width - 100, headerY, { width: 60 });

            doc.fontSize(18).font("Helvetica-Bold").text(title, 0, headerY + 10, {
                align: "center",
            });

            doc.moveDown(2);

            // ------------------------------------------------------------------
            // TABLE SETUP
            // ------------------------------------------------------------------
            const startX = 40;
            let y = 150;

            const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

            // Auto-measure column widths from headers + rows
            function measureColWidths(headers, rows) {
                if (!headers || headers.length === 0) return [];
                if (!rows || rows.length === 0) {
                    return headers.map(h => doc.widthOfString(h) + padding * 2);
                }
                
                const widths = headers.map(h => doc.widthOfString(h) + padding * 2);

                rows.forEach(row => {
                    row.forEach((cell, i) => {
                        const needed = doc.widthOfString(String(cell)) + padding * 2;
                        if (needed > widths[i]) widths[i] = needed;
                    });
                });

                return widths;
            }

            let colWidths = measureColWidths(tableData.headers, tableData.rows);
            let totalWidth = colWidths.reduce((a, b) => a + b, 0);
            if (totalWidth > pageWidth) {
                const scale = pageWidth / totalWidth;
                colWidths = colWidths.map(w => w * scale);
            }
            totalWidth = colWidths.reduce((a, b) => a + b, 0); // ALWAYS correct


            // ------------------------------------------------------------------
            // DRAW HEADER ROW WITH BACKGROUND
            // ------------------------------------------------------------------
            doc.rect(startX, y, totalWidth, 25).fill("#EAEAEA");
            doc.fillColor("black").font("Helvetica-Bold").fontSize(12);

            let x = startX;
            tableData.headers.forEach((h, i) => {
                doc.text(h, x + padding, y + 7, { width: colWidths[i], align: "left" });
                x += colWidths[i];
            });

            // Header borders
            doc.strokeColor("black").lineWidth(1).rect(startX, y, totalWidth, 25).stroke();
            let hx = startX;
            colWidths.forEach(w => {
                hx += w;
                doc.moveTo(hx, y).lineTo(hx, y + 25).stroke();
            });

            y += 25;
            doc.font("Helvetica").fontSize(11);

            // ------------------------------------------------------------------
            // DRAW ROWS (WRAPPED, DYNAMIC HEIGHT + PAGE BREAK)
            // ------------------------------------------------------------------
            if (tableData.rows && tableData.rows.length > 0) {
                for (const row of tableData.rows) {
                    // Calculate required row height first - check all columns, not just first two
                    const estimatedHeight = Math.max(
                        ...row.map((cell, i) => 
                            getTextHeight(doc, String(cell), colWidths[i] - padding * 2) + padding * 2
                        )
                    );

                // If doesn't fit → new page and redraw header
                if (y + estimatedHeight > doc.page.height - 40) {
                    doc.addPage();
                    y = 40;

                    // Redraw header background
                    doc.rect(startX, y, totalWidth, 25).fill("#EAEAEA");
                    doc.fillColor("black").font("Helvetica-Bold").fontSize(12);

                    let hx2 = startX;
                    tableData.headers.forEach((h, i) => {
                        doc.text(h, hx2 + padding, y + 7, { width: colWidths[i] });
                        hx2 += colWidths[i];
                    });

                    doc.strokeColor("black").rect(startX, y, totalWidth, 25).stroke();
                    let hh = startX;
                    colWidths.forEach(w => {
                        hh += w;
                        doc.moveTo(hh, y).lineTo(hh, y + 25).stroke();
                    });

                    y += 25;
                    doc.font("Helvetica").fontSize(11);
                }

                    const rowHeight = drawRow(doc, row, colWidths, startX, y, padding);
                    y += rowHeight;
                }
            } else {
                // No data rows - show message
                doc.text("No data available", startX, y + 10);
            }

            doc.end();
            resolve();
        } catch (err) {
            reject(err);
        }
    });
}

module.exports = { generatePDF };
