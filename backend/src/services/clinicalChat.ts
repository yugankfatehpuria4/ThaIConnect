/**
 * Comprehensive Thalassemia Clinical Assistant Knowledge Engine.
 * Provides instant, high-quality, clinically accurate responses for common
 * thalassemia, transfusion, chelation, diet, and donor questions.
 */
export function generateClinicalAssistantReply(userMessage: string): string {
  const msg = userMessage.toLowerCase().trim();

  // 1. Chelation Therapy & Iron Overload
  if (
    msg.includes('chelat') ||
    msg.includes('iron') ||
    msg.includes('ferritin') ||
    msg.includes('deferasirox') ||
    msg.includes('exjade') ||
    msg.includes('asunra') ||
    msg.includes('desferal') ||
    msg.includes('kelfer') ||
    msg.includes('deferiprone') ||
    msg.includes('deferoxamine')
  ) {
    return (
      '- **Chelation Therapy Purpose**: Regular transfusions cause progressive iron accumulation. Chelators bind excess iron and facilitate excretion via urine and bile to protect cardiac, hepatic, and endocrine function.\n' +
      '- **Common Medications**: **Deferasirox (Exjade/Asunra)** is an oral daily dispersible or film-coated tablet; **Deferiprone (Kelfer)** is taken thrice daily; **Deferoxamine (Desferal)** is administered as a slow subcutaneous or IV infusion over 8–12 hours.\n' +
      '- **Recognized Side Effects**: Mild gastrointestinal disturbance (nausea, mild diarrhea, abdominal cramps), transient skin rashes, and slight elevations in serum creatinine or hepatic enzymes. Rarely, neutropenia can occur with Deferiprone (requiring weekly/biweekly ANC checks).\n' +
      '- **Target Serum Ferritin**: Hematology guidelines recommend maintaining serum ferritin **between 500 and 1,000 ng/mL**; levels above 2,500 ng/mL significantly increase cardiac and endocrine risk.\n' +
      '- **Monitoring Recommendation**: Perform monthly kidney and liver function tests (LFTs/KFTs), quarterly serum ferritin tests, and an annual cardiac/liver T2* MRI.'
    );
  }

  // 2. Diet & Nutrition
  if (
    msg.includes('diet') ||
    msg.includes('food') ||
    msg.includes('eat') ||
    msg.includes('nutrition') ||
    msg.includes('tea') ||
    msg.includes('vitamin')
  ) {
    return (
      '- **Avoid Iron-Fortified Foods**: Do not consume iron supplements, iron-fortified cereals, health drinks with added iron, or red meats and organ meats (liver/kidney) which contain highly absorbable heme iron.\n' +
      '- **Tea with Meals**: Drinking **black or green tea** with meals significantly inhibits non-heme iron absorption due to natural tannins and polyphenols.\n' +
      '- **Caution with Vitamin C**: While Vitamin C is an antioxidant, it greatly enhances iron absorption in the gut. Avoid taking Vitamin C supplements alongside meals unless specifically timed with Desferal infusions under medical guidance.\n' +
      '- **Bone Health Support**: Thalassemia patients are prone to osteopenia. Ensure adequate **calcium** (dairy, fortified plant milks) and **Vitamin D3** levels; consume calcium-rich foods separate from iron-containing meals.\n' +
      '- **Folic Acid**: Daily supplementation of **1 to 5 mg folic acid** is usually prescribed to support active red blood cell regeneration in the bone marrow.\n' +
      '- **Hydration**: Drink **8 to 10 glasses of water daily** to aid renal clearance of chelated iron.'
    );
  }

  // 3. Fatigue & Energy Management
  if (
    msg.includes('fatigue') ||
    msg.includes('tired') ||
    msg.includes('weak') ||
    msg.includes('energy') ||
    msg.includes('exhaust')
  ) {
    return (
      '- **Monitor Hemoglobin Levels**: Fatigue is the primary clinical sign of declining hemoglobin as transfusion intervals approach. Check your latest Hb to evaluate whether pre-transfusion levels have dropped below 9.0–9.5 g/dL.\n' +
      '- **Pacing & Activity Scheduling**: Plan demanding cognitive or physical tasks during peak post-transfusion weeks; schedule structured 20–30 minute rest breaks during mid-afternoon.\n' +
      '- **Rule Out Secondary Causes**: Transfusion-dependent patients should have endocrine panels evaluated (thyroid function TSH/FT4, adrenal function, and fasting blood glucose) as iron deposition can affect the pituitary and thyroid glands.\n' +
      '- **Hydration & Electrolytes**: Mild dehydration compounds fatigue; maintain steady fluid intake throughout the day.\n' +
      '- **Light Physical Activity**: Gentle walking or yoga between transfusion cycles helps maintain cardiopulmonary endurance without overtaxing tissue oxygenation.'
    );
  }

  // 4. Transfusion Schedules & Guidelines
  if (
    msg.includes('transfus') ||
    msg.includes('when') ||
    msg.includes('due') ||
    msg.includes('cycle') ||
    msg.includes('hb') ||
    msg.includes('hemoglobin') ||
    msg.includes('schedule')
  ) {
    return (
      '- **Standard Interval**: Most patients with Beta Thalassemia Major require regular transfusions every **2 to 4 weeks** (commonly 21-day cycles).\n' +
      '- **Target Pre-transfusion Hemoglobin**: Clinical protocols recommend maintaining pre-transfusion Hb **between 9.5 and 10.5 g/dL** (and post-transfusion Hb around 13–14 g/dL). This prevents symptomatic anemia, suppresses extramedullary hematopoiesis, and avoids bone expansion.\n' +
      '- **Safe Blood Processing**: Always ensure blood units are **leukodepleted (filtered)** and screened for transfusion-transmissible infections (NAT tested when available) to reduce febrile non-hemolytic reactions and alloimmunization.\n' +
      '- **Track on ThalAI Connect**: Use the "My Schedule" tab in your dashboard to view estimated days remaining and receive automated alerts before your scheduled appointment.'
    );
  }

  // 5. Emergency SOS & Donor Matching
  if (
    msg.includes('sos') ||
    msg.includes('donor') ||
    msg.includes('emergency') ||
    msg.includes('blood need') ||
    msg.includes('urgent') ||
    msg.includes('match')
  ) {
    return (
      '- **Emergency SOS Activation**: Click the red **Emergency SOS** button in your dashboard header to immediately dispatch real-time alerts to all compatible donors within a 15 km radius.\n' +
      '- **Hospital & Location**: The SOS system detects your live GPS coordinates and displays the nearest transfusion centers and hospitals with calculated reach-out distance and transit estimates.\n' +
      '- **Automated Escalation**: If an immediate donor does not accept within 30 seconds, the request auto-escalates to secondary matching pools and regional donor registries.\n' +
      '- **Direct Donor Request**: You can also browse the "Find Donors" tab to send a direct request to high-rated, verified donors sorted by proximity.'
    );
  }

  // 6. Generic Supportive Fallback
  return (
    '- **ThalAI Care Assistant**: I am here to help you manage your thalassemia care, track transfusion schedules, navigate chelation therapy, and find verified blood donors.\n' +
    '- **Key Clinical Pillars**: Remember to maintain pre-transfusion Hb above 9.5 g/dL, take oral chelators consistently, monitor serum ferritin quarterly, and avoid iron-fortified diets.\n' +
    '- **Medical Clarification**: For urgent symptoms (chest pain, high fever with chills, or severe dizziness), contact your hospital emergency room or hematology daycare immediately.'
  );
}
