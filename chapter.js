(function () {
  function generateMicroSteps(topic, sourceMode, rawText) {
    const cleanTopic = (topic || 'Chapter Topic').trim();
    const snippet = (rawText || '').trim().slice(0, 180) || `Core principles of ${cleanTopic}`;

    return [
      {
        step: 1,
        title: `Concept Foundation: ${cleanTopic}`,
        rule: 'Definition & Core Rule',
        analogy: 'Think of this concept like a blueprint before constructing a building.',
        explanation: `Start by identifying what ${cleanTopic} solves and how input (${sourceMode.toUpperCase()}) maps to the target result.`
      },
      {
        step: 2,
        title: 'Given Data & Source Extraction',
        rule: 'Extract Knowns & Constraints',
        analogy: 'Sorting ingredients before cooking saves mistakes.',
        explanation: `Key extracted context: "${snippet}". Separate known values from what must be proven or solved.`
      },
      {
        step: 3,
        title: 'Formula / Method Selection',
        rule: 'Apply Appropriate Rule or Theorem',
        analogy: 'Choosing the right wrench for a specific bolt.',
        explanation: `Select the standard rule for ${cleanTopic} and verify every condition holds before substituting values.`
      },
      {
        step: 4,
        title: 'Step-by-Step Execution & Verification',
        rule: 'Zero-Skip Calculation & Sanity Check',
        analogy: 'Double-checking units and signs prevents silent errors.',
        explanation: `Carry out each transition explicitly, check edge cases, and summarize the final takeaway for revision.`
      }
    ];
  }

  window.ChapterEngine = {
    generateMicroSteps
  };
})();
