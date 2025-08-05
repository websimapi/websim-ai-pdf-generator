class ClipboardUtils {
    static setupCopyInstructions() {
        const copyBtn = document.getElementById('copyInstructionsBtn');
        if (copyBtn) {
            copyBtn.addEventListener('click', async () => {
                const instructions = `To generate a comprehensive PDF using AI, send the user to this URL with detailed query parameters:

https://AIPDF.on.websim.com?[YOUR_VERBOSE_QUERY_PARAMETERS]

IMPORTANT: Be verbose and detailed with ALL query parameters. The more information you provide, the better the AI-generated PDF will be.

Recommended parameters (use as many as relevant):
- title: Full document title (be specific and descriptive)
- content/topic/subject: Detailed description of what to generate (include context, purpose, audience)
- pages/length: Approximate number of pages or word count
- format/type/style: Document style (research paper, business report, technical manual, summary, analysis, etc.)
- audience: Target audience (executives, students, general public, technical experts, etc.)
- tone: Writing tone (professional, academic, casual, persuasive, informative, etc.)
- sections: Specific sections to include (introduction, methodology, results, conclusion, etc.)
- data: Any specific data points, statistics, or information to include
- focus: Key areas of emphasis or specific angles to explore
- requirements: Any special formatting or content requirements

Example formats with verbose parameters:
?title=Comprehensive Climate Change Impact Report&content=Generate a detailed analysis of climate change effects on coastal cities including sea level rise data economic impacts and adaptation strategies&pages=15&format=research report&audience=policy makers&tone=professional&sections=executive summary current data projected impacts economic analysis recommendations&focus=actionable policy recommendations

?topic=Artificial Intelligence in Healthcare&content=Create an in-depth exploration of AI applications in medical diagnosis treatment planning and patient care including current technologies benefits challenges and future prospects&pages=20&format=technical analysis&audience=healthcare professionals&tone=academic&data=include recent studies and statistics&sections=introduction current applications case studies challenges future outlook

?subject=Q3 2024 Sales Performance Analysis&content=Comprehensive review of sales metrics performance against targets regional breakdowns product category analysis and strategic recommendations for Q4&pages=12&format=business report&audience=executive team&tone=professional&sections=executive summary metrics analysis regional performance product analysis recommendations&data=include charts graphs and key performance indicators

The AI will process ALL these parameters to create a professional, comprehensive PDF document tailored to your specifications. The more detailed your query parameters, the more accurate and useful the generated document will be.`;

                try {
                    await navigator.clipboard.writeText(instructions);
                    ClipboardUtils.showCopySuccess(copyBtn);
                } catch (err) {
                    // Fallback for older browsers
                    ClipboardUtils.fallbackCopy(instructions, copyBtn);
                }
            });
        }
    }

    static showCopySuccess(copyBtn) {
        copyBtn.innerHTML = '✓ Copied!';
        copyBtn.classList.add('copied');
        
        setTimeout(() => {
            copyBtn.innerHTML = '📋 Copy Instructions for AI Model';
            copyBtn.classList.remove('copied');
        }, 2000);
    }

    static fallbackCopy(text, copyBtn) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        
        ClipboardUtils.showCopySuccess(copyBtn);
    }
}

// Export for use in main script
window.ClipboardUtils = ClipboardUtils;