class PDFGenerator {
    constructor() {
        this.statusEl = document.getElementById('status');
        this.queryInfoEl = document.getElementById('queryInfo');
        this.queryParamsEl = document.getElementById('queryParams');
        this.init();
    }

    init() {
        const urlParams = new URLSearchParams(window.location.search);
        
        // Filter out websim-specific parameters
        const filteredParams = new URLSearchParams();
        const ignoreParams = ['v', '__websim_origin', '__websim_route'];
        
        for (const [key, value] of urlParams.entries()) {
            if (!ignoreParams.includes(key)) {
                filteredParams.append(key, value);
            }
        }
        
        if (filteredParams.toString()) {
            this.displayQueryParams(filteredParams);
            this.generatePDF(filteredParams);
        } else {
            this.updateStatus('Ready', 'Add query parameters to generate a PDF. See examples below.', 'ready');
        }
    }

    displayQueryParams(urlParams) {
        this.queryInfoEl.style.display = 'block';
        this.queryParamsEl.innerHTML = '';
        
        for (const [key, value] of urlParams.entries()) {
            const paramEl = document.createElement('div');
            paramEl.className = 'query-param';
            paramEl.textContent = `${key}: ${value}`;
            this.queryParamsEl.appendChild(paramEl);
        }
    }

    updateStatus(title, message, type = 'ready') {
        this.statusEl.className = `status ${type}`;
        
        const titleEl = this.statusEl.querySelector('h2');
        const messageEl = this.statusEl.querySelector('p');
        
        if (type === 'loading') {
            titleEl.innerHTML = `<div class="spinner"></div> ${title}`;
        } else {
            titleEl.textContent = title;
        }
        
        messageEl.textContent = message;
    }

    async generatePDF(urlParams) {
        try {
            this.updateStatus('Processing', 'Sending data to AI for processing...', 'loading');

            // Convert URL params to a structured prompt
            const paramData = {};
            for (const [key, value] of urlParams.entries()) {
                paramData[key] = value;
            }

            // Create AI prompt based on the parameters
            const prompt = this.createPrompt(paramData);

            // Get AI response
            const aiResponse = await this.getAIResponse(prompt);

            this.updateStatus('Generating PDF', 'Creating PDF document...', 'loading');

            // Generate PDF from AI response
            await this.createPDF(aiResponse, paramData);

            this.updateStatus('Success!', 'PDF generated successfully. Download ready.', 'success');

        } catch (error) {
            console.error('Error generating PDF:', error);
            this.updateStatus('Error', `Failed to generate PDF: ${error.message}`, 'error');
        }
    }

    createPrompt(paramData) {
        const params = Object.entries(paramData).map(([key, value]) => `${key}: ${value}`).join('\n');
        
        return `Based on the following parameters, generate comprehensive content for a PDF document:

${params}

Please create structured content that includes:
1. A clear title and introduction
2. Well-organized sections with headings
3. Detailed information relevant to the parameters
4. Professional formatting suitable for a PDF document
5. If pages are specified, aim for approximately that length

Format your response as structured text with clear sections and headings.`;
    }

    async getAIResponse(prompt) {
        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: "You are a professional document generator. Create well-structured, comprehensive content based on user parameters. Use clear headings, organized sections, and professional language suitable for PDF documents."
                },
                {
                    role: "user",
                    content: prompt
                }
            ]
        });

        return completion.content;
    }

    async createPDF(content, paramData) {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // PDF settings
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;
        const margin = 20;
        const maxWidth = pageWidth - (margin * 2);
        let yPosition = margin;

        // Parse content into sections
        const sections = this.parseContent(content);

        // Add content to PDF
        for (const section of sections) {
            // Check if we need a new page
            if (yPosition > pageHeight - 40) {
                doc.addPage();
                yPosition = margin;
            }

            if (section.type === 'title') {
                doc.setFontSize(20);
                doc.setFont(undefined, 'bold');
                const lines = doc.splitTextToSize(section.text, maxWidth);
                doc.text(lines, margin, yPosition);
                yPosition += lines.length * 10 + 10;
            } else if (section.type === 'heading') {
                doc.setFontSize(16);
                doc.setFont(undefined, 'bold');
                const lines = doc.splitTextToSize(section.text, maxWidth);
                doc.text(lines, margin, yPosition);
                yPosition += lines.length * 8 + 8;
            } else if (section.type === 'paragraph') {
                doc.setFontSize(12);
                doc.setFont(undefined, 'normal');
                const lines = doc.splitTextToSize(section.text, maxWidth);
                doc.text(lines, margin, yPosition);
                yPosition += lines.length * 6 + 8;
            }
        }

        // Generate filename
        const filename = paramData.title ? 
            `${paramData.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf` : 
            'generated_document.pdf';

        // Download PDF
        doc.save(filename);

        // Add download button to status
        this.addDownloadButton(() => doc.save(filename));
    }

    parseContent(content) {
        const lines = content.split('\n').filter(line => line.trim());
        const sections = [];

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            if (trimmed.match(/^#\s+/)) {
                // Main title
                sections.push({
                    type: 'title',
                    text: trimmed.replace(/^#\s+/, '')
                });
            } else if (trimmed.match(/^##\s+/) || trimmed.match(/^\d+\.\s+[A-Z]/)) {
                // Section heading
                sections.push({
                    type: 'heading',
                    text: trimmed.replace(/^##\s+/, '').replace(/^\d+\.\s+/, '')
                });
            } else if (trimmed.length > 10) {
                // Regular paragraph
                sections.push({
                    type: 'paragraph',
                    text: trimmed
                });
            }
        }

        return sections;
    }

    addDownloadButton(downloadFunc) {
        const existingBtn = this.statusEl.querySelector('.download-btn');
        if (existingBtn) existingBtn.remove();

        const btn = document.createElement('button');
        btn.className = 'download-btn';
        btn.innerHTML = '📄 Download PDF Again';
        btn.onclick = downloadFunc;
        
        this.statusEl.appendChild(btn);
    }
}

// Export for use in main script
window.PDFGenerator = PDFGenerator;