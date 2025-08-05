class PDFGenerator {
    constructor() {
        this.statusEl = document.getElementById('status');
        this.queryInfoEl = document.getElementById('queryInfo');
        this.queryParamsEl = document.getElementById('queryParams');
        this.generatedImages = new Map();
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
            this.updateStatus('Processing', 'Analyzing parameters and planning document structure...', 'loading');

            // Convert URL params to a structured prompt
            const paramData = {};
            for (const [key, value] of urlParams.entries()) {
                paramData[key] = value;
            }

            // Stage 1: Document planning
            this.updateStatus('Planning', 'Creating document outline and structure...', 'loading');
            const documentPlan = await this.createDocumentPlan(paramData);

            // Stage 2: Content generation
            this.updateStatus('Writing', 'Generating detailed content for each section...', 'loading');
            const sections = await this.generateSections(documentPlan, paramData);

            // Stage 3: Image generation (if requested)
            const needsImages = this.shouldGenerateImages(paramData, sections);
            if (needsImages.length > 0) {
                this.updateStatus('Creating Images', 'Generating visual content for the document...', 'loading');
                await this.generateImages(needsImages);
            }

            // Stage 4: PDF creation
            this.updateStatus('Formatting', 'Assembling final PDF document...', 'loading');
            await this.createAdvancedPDF(sections, paramData);

            this.updateStatus('Success!', 'Professional PDF generated successfully. Download ready.', 'success');

        } catch (error) {
            console.error('Error generating PDF:', error);
            this.updateStatus('Error', `Failed to generate PDF: ${error.message}`, 'error');
        }
    }

    async createDocumentPlan(paramData) {
        const planningPrompt = `Create a detailed document plan based on these parameters:
${Object.entries(paramData).map(([key, value]) => `${key}: ${value}`).join('\n')}

Return a JSON structure with:
1. title: Document title
2. pages: Target number of pages
3. sections: Array of sections with {title, description, estimatedLength, needsImage}
4. style: Document style (formal, technical, creative, etc.)
5. visualElements: Whether to include charts, diagrams, or illustrations

Focus on creating a logical flow and determining where visual elements would enhance understanding.`;

        const completion = await websim.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: "You are a document planning expert. Create structured document plans in JSON format. Always include specific sections and consider visual elements that would enhance the document."
                },
                {
                    role: "user",
                    content: planningPrompt
                }
            ]
        });

        try {
            return JSON.parse(completion.content);
        } catch {
            // Fallback if JSON parsing fails
            return {
                title: paramData.title || "Generated Document",
                pages: parseInt(paramData.pages) || 5,
                sections: [
                    {title: "Introduction", description: "Document overview", estimatedLength: 1, needsImage: false},
                    {title: "Main Content", description: "Core information", estimatedLength: 3, needsImage: true},
                    {title: "Conclusion", description: "Summary and next steps", estimatedLength: 1, needsImage: false}
                ],
                style: "professional",
                visualElements: true
            };
        }
    }

    async generateSections(documentPlan, paramData) {
        const sections = [];
        
        for (const section of documentPlan.sections) {
            const sectionPrompt = `Generate detailed content for this section:
Section: ${section.title}
Description: ${section.description}
Estimated Length: ${section.estimatedLength} page(s)
Document Context: ${JSON.stringify(paramData)}
Document Style: ${documentPlan.style}

Create well-structured content with:
- Clear headings and subheadings
- Detailed paragraphs with proper flow
- Key points and insights
- Professional formatting
- If this section needs visual content, include [IMAGE: description] placeholders

Make the content comprehensive and engaging while maintaining the specified style.`;

            const completion = await websim.chat.completions.create({
                messages: [
                    {
                        role: "system",
                        content: "You are a professional content writer. Create detailed, well-structured content for document sections. Use clear formatting with headings, subheadings, and paragraphs. Include [IMAGE: description] placeholders where visual content would enhance understanding."
                    },
                    {
                        role: "user",
                        content: sectionPrompt
                    }
                ]
            });

            sections.push({
                title: section.title,
                content: completion.content,
                needsImage: section.needsImage
            });
        }

        return sections;
    }

    shouldGenerateImages(paramData, sections) {
        const imageRequests = [];
        
        sections.forEach((section, index) => {
            const imageMatches = section.content.match(/\[IMAGE:\s*([^\]]+)\]/g);
            if (imageMatches) {
                imageMatches.forEach((match, imgIndex) => {
                    const description = match.replace(/\[IMAGE:\s*|\]/g, '');
                    imageRequests.push({
                        id: `section_${index}_img_${imgIndex}`,
                        description: description,
                        section: index
                    });
                });
            }
        });

        return imageRequests;
    }

    async generateImages(imageRequests) {
        for (const request of imageRequests) {
            try {
                // Generate actual images using AI
                const result = await websim.imageGen({
                    prompt: `Professional document illustration: ${request.description}. Clean, simple, business-appropriate style suitable for a PDF document.`,
                    aspect_ratio: "16:9"
                });
                
                const imageData = {
                    id: request.id,
                    description: request.description,
                    url: result.url,
                    placeholder: false
                };
                this.generatedImages.set(request.id, imageData);
            } catch (error) {
                console.warn(`Failed to generate image: ${request.description}`, error);
                // Keep placeholder as fallback
                const imageData = {
                    id: request.id,
                    description: request.description,
                    placeholder: true
                };
                this.generatedImages.set(request.id, imageData);
            }
        }
    }

    async createAdvancedPDF(sections, paramData) {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // Enhanced PDF settings
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;
        const margin = 20;
        const maxWidth = pageWidth - (margin * 2);
        let yPosition = margin;
        let currentPageNum = 1;

        // Add title page
        this.addTitlePage(doc, paramData, pageWidth, pageHeight, margin);
        doc.addPage();
        currentPageNum = 2;
        yPosition = margin + 20;

        // Calculate target pages and content distribution
        const targetPages = parseInt(paramData.pages) || sections.length + 1;
        const availableContentPages = Math.max(1, targetPages - 1); // Minus title page
        const contentPerPage = pageHeight - (margin * 2) - 40; // Reserve space for page breaks

        // Process each section with proper page management
        let totalContentHeight = 0;
        let sectionsProcessed = 0;

        for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
            const section = sections[sectionIndex];
            
            // Add section to PDF with proper page breaks
            const result = await this.addSectionToPDF(
                doc, 
                section, 
                sectionIndex, 
                yPosition, 
                margin, 
                maxWidth, 
                pageWidth, 
                pageHeight,
                targetPages,
                currentPageNum
            );
            
            yPosition = result.yPosition;
            currentPageNum = result.pageNumber;
            sectionsProcessed++;

            // Smart page break logic
            const remainingSections = sections.length - sectionsProcessed;
            const remainingPages = Math.max(1, targetPages - currentPageNum + 1);
            
            // If we have more sections than remaining pages, be more aggressive with page breaks
            if (remainingSections > 0 && remainingSections >= remainingPages) {
                if (yPosition > pageHeight * 0.6) {
                    doc.addPage();
                    currentPageNum++;
                    yPosition = margin + 20;
                }
            }
        }

        // Add page numbers to all pages
        this.addPageNumbers(doc, currentPageNum);

        // Generate filename
        const filename = paramData.title ? 
            `${paramData.title.replace(/[^a-z0-9\s]/gi, '').replace(/\s+/g, '_').toLowerCase()}.pdf` : 
            'ai_generated_document.pdf';

        // Download PDF
        doc.save(filename);

        // Update status with actual page count
        this.updateStatus(
            'Success!', 
            `Professional PDF generated successfully. Document contains ${currentPageNum} pages (target was ${targetPages}). Download ready.`, 
            'success'
        );

        // Add download button to status
        this.addDownloadButton(() => doc.save(filename));
    }

    addTitlePage(doc, paramData, pageWidth, pageHeight, margin) {
        const centerX = pageWidth / 2;
        let yPos = pageHeight / 3;

        // Main title
        doc.setFontSize(24);
        doc.setFont(undefined, 'bold');
        const title = paramData.title || 'AI Generated Document';
        const titleLines = doc.splitTextToSize(title, pageWidth - margin * 2);
        doc.text(titleLines, centerX, yPos, { align: 'center' });
        yPos += titleLines.length * 12 + 20;

        // Subtitle or description
        if (paramData.content || paramData.topic || paramData.subject) {
            doc.setFontSize(14);
            doc.setFont(undefined, 'normal');
            const subtitle = paramData.content || paramData.topic || paramData.subject;
            const subtitleLines = doc.splitTextToSize(subtitle.substring(0, 200) + '...', pageWidth - margin * 4);
            doc.text(subtitleLines, centerX, yPos, { align: 'center' });
            yPos += subtitleLines.length * 8 + 30;
        }

        // Document info
        doc.setFontSize(12);
        doc.setFont(undefined, 'normal');
        const date = new Date().toLocaleDateString();
        doc.text(`Generated on: ${date}`, centerX, yPos, { align: 'center' });
        
        if (paramData.pages) {
            yPos += 10;
            doc.text(`Target Length: ${paramData.pages} pages`, centerX, yPos, { align: 'center' });
        }
    }

    async addSectionToPDF(doc, section, sectionIndex, yPosition, margin, maxWidth, pageWidth, pageHeight, targetPages, currentPageNum) {
        let currentY = yPosition;

        // Section title with better spacing
        if (currentY > pageHeight - 80) {
            doc.addPage();
            currentPageNum++;
            currentY = margin + 20;
        }

        doc.setFontSize(18);
        doc.setFont(undefined, 'bold');
        const titleLines = doc.splitTextToSize(section.title, maxWidth);
        doc.text(titleLines, margin, currentY);
        currentY += titleLines.length * 12 + 20; // More space after titles

        // Process content with better page management
        const contentBlocks = this.parseAdvancedContent(section.content);
        
        for (let blockIndex = 0; blockIndex < contentBlocks.length; blockIndex++) {
            const block = contentBlocks[blockIndex];
            let blockHeight = this.estimateBlockHeight(doc, block, maxWidth);
            
            // Smart page break - check if block fits on current page
            if (currentY + blockHeight > pageHeight - 40) {
                doc.addPage();
                currentPageNum++;
                currentY = margin + 20;
            }

            if (block.type === 'heading') {
                doc.setFontSize(14);
                doc.setFont(undefined, 'bold');
                const lines = doc.splitTextToSize(block.content, maxWidth);
                doc.text(lines, margin, currentY);
                currentY += lines.length * 9 + 12;
            } else if (block.type === 'paragraph') {
                doc.setFontSize(11);
                doc.setFont(undefined, 'normal');
                const lines = doc.splitTextToSize(block.content, maxWidth);
                doc.text(lines, margin, currentY);
                currentY += lines.length * 6 + 10;
            } else if (block.type === 'bullet') {
                doc.setFontSize(11);
                doc.setFont(undefined, 'normal');
                const lines = doc.splitTextToSize(`• ${block.content}`, maxWidth - 10);
                doc.text(lines, margin + 5, currentY);
                currentY += lines.length * 6 + 6;
            } else if (block.type === 'image') {
                await this.addImageToPDF(doc, block, margin, currentY, maxWidth, pageWidth, pageHeight);
                currentY += 80; // Fixed height for images including caption
            }
        }

        return { yPosition: currentY + 15, pageNumber: currentPageNum };
    }

    estimateBlockHeight(doc, block, maxWidth) {
        let height = 0;
        
        if (block.type === 'heading') {
            doc.setFontSize(14);
            const lines = doc.splitTextToSize(block.content, maxWidth);
            height = lines.length * 9 + 12;
        } else if (block.type === 'paragraph') {
            doc.setFontSize(11);
            const lines = doc.splitTextToSize(block.content, maxWidth);
            height = lines.length * 6 + 10;
        } else if (block.type === 'bullet') {
            doc.setFontSize(11);
            const lines = doc.splitTextToSize(`• ${block.content}`, maxWidth - 10);
            height = lines.length * 6 + 6;
        } else if (block.type === 'image') {
            height = 80; // Fixed height for images
        }
        
        return height;
    }

    async addImageToPDF(doc, block, margin, currentY, maxWidth, pageWidth, pageHeight) {
        const imageHeight = 60;
        
        // Check if we need a new page for the image
        if (currentY + imageHeight + 20 > pageHeight - 40) {
            doc.addPage();
            currentY = margin + 20;
        }
        
        // Try to find generated image
        const imageId = `section_${block.sectionIndex || 0}_img_${block.imageIndex || 0}`;
        const generatedImage = this.generatedImages.get(imageId);
        
        if (generatedImage && !generatedImage.placeholder && generatedImage.url) {
            try {
                // Load and add the actual generated image
                const img = new Image();
                img.crossOrigin = 'anonymous';
                
                await new Promise((resolve, reject) => {
                    img.onload = () => {
                        try {
                            // Create canvas to convert image
                            const canvas = document.createElement('canvas');
                            const ctx = canvas.getContext('2d');
                            canvas.width = img.width;
                            canvas.height = img.height;
                            ctx.drawImage(img, 0, 0);
                            
                            const imageData = canvas.toDataURL('image/jpeg', 0.8);
                            
                            // Calculate dimensions to maintain aspect ratio
                            const aspectRatio = img.width / img.height;
                            let imgWidth = maxWidth;
                            let imgHeight = imgWidth / aspectRatio;
                            
                            // If too tall, scale down
                            if (imgHeight > imageHeight) {
                                imgHeight = imageHeight;
                                imgWidth = imgHeight * aspectRatio;
                            }
                            
                            // Center the image
                            const xOffset = (maxWidth - imgWidth) / 2;
                            
                            doc.addImage(imageData, 'JPEG', margin + xOffset, currentY, imgWidth, imgHeight);
                            resolve();
                        } catch (error) {
                            reject(error);
                        }
                    };
                    img.onerror = reject;
                    img.src = generatedImage.url;
                });
                
            } catch (error) {
                console.warn('Failed to load generated image, using placeholder:', error);
                this.addImagePlaceholder(doc, block, margin, currentY, maxWidth, imageHeight, pageWidth);
            }
        } else {
            // Use placeholder
            this.addImagePlaceholder(doc, block, margin, currentY, maxWidth, imageHeight, pageWidth);
        }
        
        // Add caption
        doc.setFontSize(9);
        doc.setFont(undefined, 'italic');
        const caption = `Figure: ${block.description}`;
        const captionLines = doc.splitTextToSize(caption, maxWidth);
        doc.text(captionLines, pageWidth / 2, currentY + imageHeight + 10, { align: 'center' });
    }

    addImagePlaceholder(doc, block, margin, currentY, maxWidth, imageHeight, pageWidth) {
        // Draw image placeholder box
        doc.setDrawColor(200, 200, 200);
        doc.setFillColor(245, 245, 245);
        doc.rect(margin, currentY, maxWidth, imageHeight, 'FD');
        
        // Add image description
        doc.setFontSize(10);
        doc.setFont(undefined, 'italic');
        doc.text(`[Generated Image: ${block.description}]`, pageWidth / 2, currentY + imageHeight / 2, { align: 'center' });
    }

    parseAdvancedContent(content) {
        const lines = content.split('\n').filter(line => line.trim());
        const blocks = [];
        let imageIndex = 0;

        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            // Check for image placeholders
            const imageMatch = trimmed.match(/\[IMAGE:\s*([^\]]+)\]/);
            if (imageMatch) {
                blocks.push({
                    type: 'image',
                    description: imageMatch[1],
                    imageIndex: imageIndex++
                });
                continue;
            }

            // Check for headings
            if (trimmed.match(/^#{2,3}\s+/) || trimmed.match(/^\d+\.\s+[A-Z]/) || trimmed.match(/^[A-Z][^.]*:$/)) {
                blocks.push({
                    type: 'heading',
                    content: trimmed.replace(/^#{2,3}\s+/, '').replace(/^\d+\.\s+/, '').replace(/:$/, '')
                });
            }
            // Check for bullet points
            else if (trimmed.match(/^[-•*]\s+/) || trimmed.match(/^\d+\)\s+/)) {
                blocks.push({
                    type: 'bullet',
                    content: trimmed.replace(/^[-•*]\s+/, '').replace(/^\d+\)\s+/, '')
                });
            }
            // Regular paragraph
            else if (trimmed.length > 10) {
                blocks.push({
                    type: 'paragraph',
                    content: trimmed
                });
            }
        }

        return blocks;
    }

    addPageNumbers(doc, totalPages) {
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            if (i > 1) { // Skip title page
                doc.setFontSize(10);
                doc.setFont(undefined, 'normal');
                doc.text(`Page ${i - 1} of ${totalPages - 1}`, doc.internal.pageSize.width - 50, doc.internal.pageSize.height - 15);
            }
        }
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