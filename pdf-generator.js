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
        for (let i = 0; i < imageRequests.length; i++) {
            const request = imageRequests[i];
            try {
                // Add delay between image generations to prevent rate limiting
                if (i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 2000)); // 2 second delay
                }
                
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
                
                // Additional small delay after successful generation
                await new Promise(resolve => setTimeout(resolve, 500));
                
            } catch (error) {
                console.warn(`Failed to generate image: ${request.description}`, error);
                // Keep placeholder as fallback
                const imageData = {
                    id: request.id,
                    description: request.description,
                    placeholder: true
                };
                this.generatedImages.set(request.id, imageData);
                
                // Longer delay on error to prevent further rate limiting
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
        }
    }

    async createAdvancedPDF(sections, paramData) {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // Enhanced PDF settings
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;
        const margin = 25;
        const maxWidth = pageWidth - (margin * 2);
        const footerHeight = 20;
        const usablePageHeight = pageHeight - (margin * 2) - footerHeight;
        let yPosition = margin;
        let currentPageNum = 1;

        // Add professional title page
        this.addTitlePage(doc, paramData, pageWidth, pageHeight, margin);
        doc.addPage();
        currentPageNum = 2;
        yPosition = margin + 30;

        // Calculate target pages for content distribution
        const targetPages = parseInt(paramData.pages) || sections.length + 1;
        
        // Process each section with enhanced formatting
        for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
            const section = sections[sectionIndex];
            
            // Check if we need a new page for section start
            if (sectionIndex > 0 && yPosition > usablePageHeight * 0.75) {
                doc.addPage();
                currentPageNum++;
                yPosition = margin + 30;
            }
            
            // Add section with improved formatting
            const result = await this.addProfessionalSection(
                doc, 
                section, 
                sectionIndex, 
                yPosition, 
                margin, 
                maxWidth, 
                pageWidth, 
                pageHeight,
                usablePageHeight,
                currentPageNum
            );
            
            yPosition = result.yPosition;
            currentPageNum = result.pageNumber;
            
            // Add appropriate spacing between sections
            yPosition += this.getBlockSpacing(section, null);
        }

        // Add professional page numbers and footers
        this.addProfessionalFooters(doc, currentPageNum, paramData);

        // Generate filename
        const filename = paramData.title ? 
            `${paramData.title.replace(/[^a-z0-9\s]/gi, '').replace(/\s+/g, '_').toLowerCase()}.pdf` : 
            'ai_generated_document.pdf';

        // Download PDF
        doc.save(filename);

        // Update status with actual page count
        this.updateStatus(
            'Success!', 
            `Professional PDF generated with ${currentPageNum} pages. All images and content properly formatted.`, 
            'success'
        );

        // Add download button to status
        this.addDownloadButton(() => doc.save(filename));
    }

    addTitlePage(doc, paramData, pageWidth, pageHeight, margin) {
        const centerX = pageWidth / 2;
        let yPos = pageHeight / 4;

        // Add subtle header line
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.5);
        doc.line(margin, margin + 20, pageWidth - margin, margin + 20);

        // Main title with better typography
        doc.setFontSize(28);
        doc.setFont(undefined, 'bold');
        const title = paramData.title || 'AI Generated Document';
        const titleLines = doc.splitTextToSize(title, pageWidth - margin * 3);
        doc.text(titleLines, centerX, yPos, { align: 'center' });
        yPos += titleLines.length * 15 + 30;

        // Professional subtitle
        if (paramData.content || paramData.topic || paramData.subject) {
            doc.setFontSize(16);
            doc.setFont(undefined, 'normal');
            doc.setTextColor(60, 60, 60);
            const subtitle = paramData.content || paramData.topic || paramData.subject;
            const subtitleLines = doc.splitTextToSize(subtitle.substring(0, 300) + (subtitle.length > 300 ? '...' : ''), pageWidth - margin * 4);
            doc.text(subtitleLines, centerX, yPos, { align: 'center' });
            yPos += subtitleLines.length * 10 + 40;
        }

        // Document metadata in a box
        doc.setTextColor(0, 0, 0);
        doc.setDrawColor(150, 150, 150);
        doc.setFillColor(250, 250, 250);
        const boxHeight = 60;
        const boxY = yPos;
        doc.rect(margin + 40, boxY, pageWidth - margin * 2 - 80, boxHeight, 'FD');
        
        doc.setFontSize(12);
        doc.setFont(undefined, 'normal');
        let metaY = boxY + 20;
        const date = new Date().toLocaleDateString();
        doc.text(`Generated: ${date}`, centerX, metaY, { align: 'center' });
        
        if (paramData.pages) {
            metaY += 15;
            doc.text(`Target Length: ${paramData.pages} pages`, centerX, metaY, { align: 'center' });
        }
        
        if (paramData.format || paramData.type) {
            metaY += 15;
            doc.text(`Document Type: ${paramData.format || paramData.type}`, centerX, metaY, { align: 'center' });
        }

        // Add footer line
        doc.setDrawColor(100, 100, 100);
        doc.line(margin, pageHeight - margin - 20, pageWidth - margin, pageHeight - margin - 20);
    }

    async addProfessionalSection(doc, section, sectionIndex, yPosition, margin, maxWidth, pageWidth, pageHeight, usablePageHeight, currentPageNum) {
        let currentY = yPosition;

        // Enhanced section header with better spacing
        if (currentY + 40 > pageHeight - 60) {
            doc.addPage();
            currentPageNum++;
            currentY = margin + 30;
        }

        // Section header with decorative line
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.3);
        doc.line(margin, currentY - 5, pageWidth - margin, currentY - 5);
        
        doc.setFontSize(20);
        doc.setFont(undefined, 'bold');
        doc.setTextColor(40, 40, 40);
        const titleLines = doc.splitTextToSize(section.title, maxWidth);
        doc.text(titleLines, margin, currentY + 10);
        currentY += titleLines.length * 12 + 25;
        
        // Reset text color
        doc.setTextColor(0, 0, 0);

        // Process content with smart page breaks
        const contentBlocks = this.parseAdvancedContent(section.content, sectionIndex);
        
        for (let blockIndex = 0; blockIndex < contentBlocks.length; blockIndex++) {
            const block = contentBlocks[blockIndex];
            const nextBlock = contentBlocks[blockIndex + 1];
            
            let blockHeight = this.estimateBlockHeight(doc, block, maxWidth);
            let nextBlockHeight = nextBlock ? this.estimateBlockHeight(doc, nextBlock, maxWidth) : 0;
            
            // Smart page break logic - keep related content together
            const shouldKeepTogether = this.shouldKeepBlocksTogether(block, nextBlock);
            const totalHeight = shouldKeepTogether ? blockHeight + nextBlockHeight : blockHeight;
            
            if (currentY + totalHeight > pageHeight - 60) {
                // Add page break only if we're not at the start of a page
                if (currentY > margin + 50) {
                    doc.addPage();
                    currentPageNum++;
                    currentY = margin + 30;
                }
            }

            currentY = await this.addFormattedBlock(doc, block, currentY, margin, maxWidth, pageWidth, pageHeight);
            
            // Add appropriate spacing after blocks
            currentY += this.getBlockSpacing(block, nextBlock);
        }

        return { yPosition: currentY, pageNumber: currentPageNum };
    }

    estimateBlockHeight(doc, block, maxWidth) {
        if (!block) return 0;
        
        const lineHeight = 7; // Base line height for normal text
        const headingLineHeight = 10; // Line height for headings
        
        if (block.type === 'heading') {
            doc.setFontSize(16);
            const lines = doc.splitTextToSize(block.content, maxWidth);
            return lines.length * headingLineHeight + 5; // Extra spacing for headings
            
        } else if (block.type === 'paragraph') {
            doc.setFontSize(11);
            const lines = doc.splitTextToSize(block.content, maxWidth);
            return lines.length * lineHeight;
            
        } else if (block.type === 'bullet') {
            doc.setFontSize(11);
            const lines = doc.splitTextToSize(`• ${block.content}`, maxWidth - 10);
            return lines.length * lineHeight;
            
        } else if (block.type === 'image') {
            return 70 + 20 + 10; // Image height + caption + spacing
        }
        
        return 15; // Default fallback height
    }

    shouldKeepBlocksTogether(currentBlock, nextBlock) {
        if (!nextBlock) return false;
        
        // Keep headings with their following content
        if (currentBlock.type === 'heading' && nextBlock.type === 'paragraph') return true;
        
        // Keep bullet points together
        if (currentBlock.type === 'bullet' && nextBlock.type === 'bullet') return true;
        
        // Keep images with their context
        if (currentBlock.type === 'paragraph' && nextBlock.type === 'image') return true;
        if (currentBlock.type === 'image' && nextBlock.type === 'paragraph') return true;
        
        return false;
    }

    getBlockSpacing(currentBlock, nextBlock) {
        if (!nextBlock) return 15;
        
        if (currentBlock.type === 'heading') return 8;
        if (currentBlock.type === 'paragraph' && nextBlock.type === 'heading') return 20;
        if (currentBlock.type === 'paragraph' && nextBlock.type === 'paragraph') return 12;
        if (currentBlock.type === 'bullet') return 4;
        if (currentBlock.type === 'image') return 15;
        
        return 10;
    }

    async addFormattedBlock(doc, block, currentY, margin, maxWidth, pageWidth, pageHeight) {
        if (block.type === 'heading') {
            doc.setFontSize(16);
            doc.setFont(undefined, 'bold');
            doc.setTextColor(30, 30, 30);
            const lines = doc.splitTextToSize(block.content, maxWidth);
            doc.text(lines, margin, currentY);
            doc.setTextColor(0, 0, 0);
            return currentY + lines.length * 10;
            
        } else if (block.type === 'paragraph') {
            doc.setFontSize(11);
            doc.setFont(undefined, 'normal');
            const lines = doc.splitTextToSize(block.content, maxWidth);
            doc.text(lines, margin, currentY);
            return currentY + lines.length * 7;
            
        } else if (block.type === 'bullet') {
            doc.setFontSize(11);
            doc.setFont(undefined, 'normal');
            const lines = doc.splitTextToSize(`• ${block.content}`, maxWidth - 10);
            doc.text(lines, margin + 8, currentY);
            return currentY + lines.length * 7;
            
        } else if (block.type === 'image') {
            const imageResult = await this.addProfessionalImage(doc, block, margin, currentY, maxWidth, pageWidth);
            return imageResult.newY;
        }
        
        return currentY;
    }

    async addProfessionalImage(doc, block, margin, currentY, maxWidth, pageWidth) {
        const imageHeight = 70;
        const captionHeight = 20;
        const totalHeight = imageHeight + captionHeight + 10;
        
        // Try to find generated image
        const imageId = block.imageId || `section_${block.sectionIndex || 0}_img_${block.imageIndex || 0}`;
        const generatedImage = this.generatedImages.get(imageId);
        
        if (generatedImage && !generatedImage.placeholder && generatedImage.url) {
            try {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                
                await new Promise((resolve, reject) => {
                    img.onload = () => {
                        try {
                            const canvas = document.createElement('canvas');
                            const ctx = canvas.getContext('2d');
                            canvas.width = img.width;
                            canvas.height = img.height;
                            ctx.drawImage(img, 0, 0);
                            
                            const imageData = canvas.toDataURL('image/jpeg', 0.85);
                            
                            // Professional image sizing
                            const aspectRatio = img.width / img.height;
                            let imgWidth = maxWidth * 0.8; // Use 80% of available width
                            let imgHeight = imgWidth / aspectRatio;
                            
                            if (imgHeight > imageHeight) {
                                imgHeight = imageHeight;
                                imgWidth = imgHeight * aspectRatio;
                            }
                            
                            // Center the image with border
                            const xOffset = (maxWidth - imgWidth) / 2;
                            
                            // Add subtle border
                            doc.setDrawColor(200, 200, 200);
                            doc.setLineWidth(0.5);
                            doc.rect(margin + xOffset - 2, currentY - 2, imgWidth + 4, imgHeight + 4);
                            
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
                console.warn('Failed to load generated image, using professional placeholder:', error);
                this.addProfessionalPlaceholder(doc, block, margin, currentY, maxWidth, imageHeight);
            }
        } else {
            this.addProfessionalPlaceholder(doc, block, margin, currentY, maxWidth, imageHeight);
        }
        
        // Professional caption
        doc.setFontSize(10);
        doc.setFont(undefined, 'italic');
        doc.setTextColor(80, 80, 80);
        const caption = `Figure ${block.imageIndex + 1}: ${block.description}`;
        const captionLines = doc.splitTextToSize(caption, maxWidth * 0.8);
        doc.text(captionLines, pageWidth / 2, currentY + imageHeight + 15, { align: 'center' });
        doc.setTextColor(0, 0, 0);
        
        return { newY: currentY + totalHeight };
    }

    addProfessionalPlaceholder(doc, block, margin, currentY, maxWidth, imageHeight) {
        // Professional placeholder with gradient effect
        doc.setDrawColor(180, 180, 180);
        doc.setFillColor(248, 248, 248);
        const imgWidth = maxWidth * 0.8;
        const xOffset = (maxWidth - imgWidth) / 2;
        
        doc.rect(margin + xOffset, currentY, imgWidth, imageHeight, 'FD');
        
        // Add border
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(1);
        doc.rect(margin + xOffset, currentY, imgWidth, imageHeight);
        
        // Add placeholder text
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.setTextColor(120, 120, 120);
        doc.text('Generated Image', margin + xOffset + imgWidth/2, currentY + imageHeight/2 - 5, { align: 'center' });
        doc.text(block.description, margin + xOffset + imgWidth/2, currentY + imageHeight/2 + 5, { align: 'center' });
        doc.setTextColor(0, 0, 0);
    }

    parseAdvancedContent(content, sectionIndex = 0) {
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
                    imageIndex: imageIndex,
                    imageId: `section_${sectionIndex}_img_${imageIndex}`,
                    sectionIndex: sectionIndex
                });
                imageIndex++;
                continue;
            }

            // Enhanced heading detection
            if (trimmed.match(/^#{1,3}\s+/) || 
                trimmed.match(/^\d+\.\s+[A-Z]/) || 
                trimmed.match(/^[A-Z][^.]*:$/) ||
                (trimmed.length < 80 && trimmed.match(/^[A-Z][^a-z]*$/))) {
                blocks.push({
                    type: 'heading',
                    content: trimmed.replace(/^#{1,3}\s+/, '').replace(/^\d+\.\s+/, '').replace(/:$/, '')
                });
            }
            // Enhanced bullet point detection
            else if (trimmed.match(/^[-•*]\s+/) || trimmed.match(/^\d+\)\s+/) || trimmed.match(/^[a-z]\)\s+/)) {
                blocks.push({
                    type: 'bullet',
                    content: trimmed.replace(/^[-•*]\s+/, '').replace(/^\d+\)\s+/, '').replace(/^[a-z]\)\s+/, '')
                });
            }
            // Regular paragraph with minimum length
            else if (trimmed.length > 15) {
                blocks.push({
                    type: 'paragraph',
                    content: trimmed
                });
            }
        }

        return blocks;
    }

    addProfessionalFooters(doc, totalPages, paramData) {
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;
        
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            if (i > 1) { // Skip title page
                // Add footer line
                doc.setDrawColor(150, 150, 150);
                doc.setLineWidth(0.3);
                doc.line(25, pageHeight - 25, pageWidth - 25, pageHeight - 25);
                
                // Page number
                doc.setFontSize(10);
                doc.setFont(undefined, 'normal');
                doc.setTextColor(100, 100, 100);
                doc.text(`${i - 1}`, pageWidth - 40, pageHeight - 15);
                
                // Document title in footer (if available)
                if (paramData.title) {
                    const shortTitle = paramData.title.length > 40 ? 
                        paramData.title.substring(0, 40) + '...' : paramData.title;
                    doc.text(shortTitle, 25, pageHeight - 15);
                }
                
                doc.setTextColor(0, 0, 0);
            }
        }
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