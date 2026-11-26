import {
    DEFAULT_RECOMMEND_LABEL,
    getEmploymentReviewLayout,
    unpackThirdMonthDocumentation,
} from '../utils/thirdMonthReview';

/** One document for every saved review, appraisal, supervision and self-review form.
 *  Print and View both use this HTML. Do not keep a second copy.
 */

function escapeSignatureText(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** A stored drawing starts with data:image. Any other non-empty string is a typed name. */
function renderStoredSignature(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) {
        return '<div class="sig-placeholder">No signature</div>';
    }
    if (value.startsWith('data:image')) {
        return `<img class="sig-img" src="${value}" alt="Signature" style="max-width:200px;max-height:80px;display:block;" />`;
    }
    return `<div class="sig-typed" style="font-family:'Segoe Script','Brush Script MT','Lucida Handwriting',cursive;font-size:22px;line-height:1.2;color:#1a1a1a;border-bottom:1px solid #333;padding:0 4px 2px;">${escapeSignatureText(value.trim())}</div>`;
}

export function buildReviewFormDocumentHtml(form: any): string {
    // Check if it's an appraisal form
    if (form.formType === 'appraisal' && (form.formSubType === 'Appraisal Form 3 Self Review' || form.formSubType === 'Appraisal Form 4 Self Review')) {
        let data: any = {};
        try {
            const parsed = form.documentationComments ? JSON.parse(form.documentationComments) : null;
            data = parsed?.data || {};
        } catch { /* ignore */ }
        const block = (q: string, a: string) => `<h3>${q}</h3><div class="box">${a || ''}</div>`;
        const form4Self = form.formSubType === 'Appraisal Form 4 Self Review';
        const perf = form4Self
            ? [
                ['1. What areas of your practice would you like to take to the next level during next year?', data.meetResponsibilities],
                ['2. Reflect on the objectives agreed at your previous appraisal.', data.achieveGoals],
                ['3. What are your strongest areas of practice?', data.strengths],
                ['4. Which aspects of your practice still require development?', data.weakness],
                ['5. What are your proposed development priorities for your next year?', data.proposedObjectives],
            ]
            : [
                ['1. Meeting job/role responsibilities', data.meetResponsibilities],
                ['2. Achieving work goals from the last review', data.achieveGoals],
                ['3. Particular strengths', data.strengths],
                ['4. Particular weakness', data.weakness],
                ['5. Objectives for the next 12 months', data.proposedObjectives],
            ];
        const dev = form4Self
            ? [
                ['1. What learning, experience, feedback, supervision, coaching or training has had the greatest impact?', data.developmentUndertaken],
                ['2. How has your increased experience changed the way you prioritise tasks, communicate, recognise risk and respond to changing needs?', data.developmentHelped],
                ['3. What challenges have limited your development this year?', data.constraints],
                ['4. What additional training or development would be valuable for next year?', data.trainingRequirements],
                ['5. What changes have you noticed in your confidence, judgement, communication and independence?', data.personalProgress],
            ]
            : [
                ['Professional development in the last 12 months', data.developmentUndertaken],
                ['How has this helped you work more effectively?', data.developmentHelped],
                ['Constraints and additional support', data.constraints],
                ['Training and development requirements', data.trainingRequirements],
                ['Personal and professional progress', data.personalProgress],
            ];
        const behaviour = form4Self
            ? [
                ['1. What aspects of care work give you the greatest sense of purpose and professional satisfaction?', data.motivates],
                ['2. What workplace situations can affect your motivation?', data.demotivates],
                ['3. How do you contribute beyond your individual duties to the effectiveness of the team?', data.teamDynamics],
            ]
            : [
                ['What motivates you?', data.motivates],
                ['What demotivates you?', data.demotivates],
                ['Contribution to the office/team', data.teamDynamics],
            ];
        return `<!DOCTYPE html><html><head><title>Self Review</title><style>
@page { size: A4; margin: 0; }
body{font-family:Arial,sans-serif;padding:24px}h1{color:#139639}h3{color:#267FBA;font-size:14px}.box{border:1px solid #ccc;border-radius:8px;padding:10px;white-space:pre-wrap;min-height:40px}</style></head><body><h1>ANNUAL PERFORMANCE &amp; DEVELOPMENT – SELF REVIEW</h1><p><strong>Staff Name:</strong> ${data.staffName || ''}</p><p><strong>Appraiser:</strong> ${data.appraiser || ''}</p><p><strong>Job Title:</strong> ${data.jobTitle || ''}</p><p><strong>Date:</strong> ${data.date || ''}</p><h2>Performance</h2>${perf.map(([q, a]) => block(q, a)).join('')}<h2>Personal/Professional Development</h2>${dev.map(([q, a]) => block(q, a)).join('')}<h2>Behaviour</h2>${behaviour.map(([q, a]) => block(q, a)).join('')}<p><strong>Signed:</strong></p>${renderStoredSignature(data.signature || form.careStaffSignature)}<p><strong>Signed date:</strong> ${data.signatureDate || ''}</p></body></html>`;
    }
    if (form.formType === 'appraisal' && (form.formSubType === 'Appraisal Form 3' || form.formSubType === 'Appraisal Form 4')) {
        let data: any = {};
        try {
            const parsed = form.documentationComments ? JSON.parse(form.documentationComments) : null;
            data = parsed?.data || {};
        } catch { /* ignore */ }
        const rows = (data.objectives || []).map((o: any) => `<tr><td>${o.objective || ''}</td><td>${o.how || ''}</td><td>${o.dateAchieved || ''}</td><td>${o.evidence || ''}</td></tr>`).join('');
        return `<!DOCTYPE html><html><head><title>Annual Performance Review</title><style>
@page { size: A4; margin: 0; }
body{font-family:Arial,sans-serif;padding:24px}h1{color:#139639}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px;vertical-align:top} .box{border:1px solid #267FBA;border-radius:8px;padding:12px;white-space:pre-wrap}</style></head><body><h1>ANNUAL PERFORMANCE &amp; DEVELOPMENT REVIEW</h1><p><strong>Staff Name:</strong> ${data.staffName || ''}</p><p><strong>Appraiser:</strong> ${data.appraiser || ''}</p><p><strong>Job Title:</strong> ${data.jobTitle || ''}</p><p><strong>Date:</strong> ${data.date || ''}</p><h3>Review discussion</h3><div class="box">${data.summary || ''}</div><h3>Objectives for next year</h3><table><tr><th>Agreed objectives</th><th>How will this be achieved?</th><th>Date to be achieved</th><th>Evidence</th></tr>${rows}</table><p><strong>Recommended rating:</strong> ${data.rating || ''}</p><p><strong>Employee signature:</strong></p>${renderStoredSignature(data.employeeSignature || form.careStaffSignature)}<p><strong>Employee date:</strong> ${data.employeeDate || form.careStaffDate || ''}</p><p><strong>Appraiser signature:</strong></p>${renderStoredSignature(data.appraiserSignature || form.reviewerSignature)}<p><strong>Appraiser date:</strong> ${data.appraiserDate || form.reviewerDate || ''}</p></body></html>`;
    }
    if (form.formType === 'appraisal' && (form.formSubType === '1st Year Appraisal' || form.formSubType === 'Second Year Appraisal')) {
        // Parse the appraisal data from documentationComments
        let appraisalData: any = {};
        if (form.documentationComments) {
            try {
                const parsed = JSON.parse(form.documentationComments);
                if (parsed.type === 'firstYearAppraisal' && parsed.data) {
                    appraisalData = parsed.data;
                }
            } catch (e) {
                console.error('Failed to parse appraisal data', e);
            }
        }
        
        // Render the full appraisal form (same as on-screen)
        const renderAppraisalFormHTML = (data: any) => {
            const renderTable = (rows: any[], headers: string[], isObjectives = false) => {
                if (!rows || rows.length === 0) return '';
                let html = '<table style="width: 100%; border-collapse: collapse; margin: 10px 0;">';
                html += '<thead><tr>';
                headers.forEach(h => html += `<th style="border: 1px solid #000; padding: 8px; background: #f0f0f0;">${h}</th>`);
                html += '</tr></thead><tbody>';
                rows.forEach(row => {
                    html += '<tr>';
                    if (isObjectives) {
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.objective || ''}</td>`;
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.measure || ''}</td>`;
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.score || ''}</td>`;
                        if (row.comment !== undefined) {
                            html += `<td style="border: 1px solid #000; padding: 8px;">${row.comment || ''}</td>`;
                        }
                    } else if (row.keyArea) {
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.keyArea || ''}</td>`;
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.actionPlan || ''}</td>`;
                        html += `<td style="border: 1px solid #000; padding: 8px;">${row.targetDate || ''}</td>`;
                    }
                    html += '</tr>';
                });
                html += '</tbody></table>';
                return html;
            };
            
            const renderCapabilityTable = (scores: Record<string, { score: string; notes: string }>, areas: string[]) => {
                if (!scores || Object.keys(scores).length === 0) return '';
                let html = '<table style="width: 100%; border-collapse: collapse; margin: 10px 0;">';
                html += '<thead><tr>';
                html += '<th style="border: 1px solid #000; padding: 8px; background: #f0f0f0;">Capability Area</th>';
                html += '<th style="border: 1px solid #000; padding: 8px; background: #f0f0f0;">Score</th>';
                html += '<th style="border: 1px solid #000; padding: 8px; background: #f0f0f0;">Notes and Comments</th>';
                html += '</tr></thead><tbody>';
                areas.forEach(area => {
                    const scoreData = scores[area];
                    html += '<tr>';
                    html += `<td style="border: 1px solid #000; padding: 8px;">${area}</td>`;
                    html += `<td style="border: 1px solid #000; padding: 8px;">${scoreData?.score || ''}</td>`;
                    html += `<td style="border: 1px solid #000; padding: 8px;">${scoreData?.notes || ''}</td>`;
                    html += '</tr>';
                });
                html += '</tbody></table>';
                return html;
            };
            
            const capabilityAreas = [
                'Customer/ Clients Relations', 'Time Management', 'Reporting and Administration', 
                'Communication Skills', 'Delegation Skills', 'IT/Equipment/Machinery Skills',
                'Ability to reflect on own performance', 'Problem-solving and decision making',
                'Team working and developing others', 'Energy, determination and work rate',
                'Professional Development', 'Steadiness under pressure',
                'Adaptability, flexibility and mobility', 'Personal appearance and image',
                'Clinical Skills', 'Personal Care', 'Emotional Support', 'Cultural Competence',
                'Safety and Infection Control', 'Documentation and Record Keeping',
                'Ethical Practice', 'Care Planning and Coordination', 'Reliability and Punctuality'
            ];
            
            const newRoleAreas = [
                'Leadership and Management', 'Care Planning and Coordination',
                'Problem Solving and Decision-Making', 'Resource Management',
                'Teamwork and Collaboration', 'Knowledge and Competence',
                'Supervision and Management'
            ];
            
            return `
                <div style="margin-bottom: 30px; border: 1px solid #ddd; padding: 16px;">
                    <h3 style="margin-top: 0;">Preparation for Appraisal</h3>
                    <p style="font-size: 12px; color: #666;">This section is to be completed by the Appraisee prior to the appraisal interview.</p>
                    <table style="width: 100%; border-collapse: collapse; margin: 10px 0;">
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Name:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.appraiseeName || ''}</td>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Job title:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.appraiseeJobTitle || ''}</td>
                        </tr>
                    </table>
                    <p><strong>Date:</strong> ${data.appraisalDate || ''}</p>
                    <p><strong>Describe your understanding of your key responsibilities and duties:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 60px;">${data.keyResponsibilities || ''}</p>
                    <p><strong>Which parts of the job do you feel you do well?</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.partsDoneWell || ''}</p>
                    <p><strong>List the objectives you set out to achieve:</strong></p>
                    ${renderTable(data.objectives || [], ['Objective', 'Measure/Standard', 'Score from 1 to 5'], true)}
                    <p><strong>Score your own capability or knowledge:</strong></p>
                    ${renderCapabilityTable(data.capabilityScores || {}, capabilityAreas)}
                    ${data.newRoleRequirements ? `
                        <p><strong>New role requirements:</strong> ${data.newRoleRequirements}</p>
                        ${renderCapabilityTable(data.newRoleCapabilities || {}, newRoleAreas)}
                    ` : ''}
                    <p><strong>Which parts of your job do you have difficulties with?</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.difficulties || ''}</p>
                    <p><strong>Support from manager:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.supportFromManager || ''}</p>
                    <p><strong>Training and support needed:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.trainingNeeded || ''}</p>
                    <p><strong>Compliance Responsibilities: Is there any change in your DBS status?</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.complianceResponsibilities || ''}</p>
                    <p><strong>Relationship with managers:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.relationshipWithManagers || ''}</p>
                    <p><strong>Relationship with co-workers:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.relationshipWithCoworkers || ''}</p>
                    <p><strong>Career goals (2 years):</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.careerGoals2Years || ''}</p>
                    <p><strong>Other points:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.otherPoints || ''}</p>
                    <p><strong>Comments from the reviewer:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.reviewerComments1 || ''}</p>
                </div>
                
                <div style="margin-bottom: 30px; border: 1px solid #ddd; padding: 16px;">
                    <h3 style="margin-top: 0;">Performance Appraisal Form</h3>
                    <p style="font-size: 12px; color: #666;">This section is to be completed by the Appraiser prior to the appraisal interview.</p>
                    <table style="width: 100%; border-collapse: collapse; margin: 10px 0;">
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Name of Appraisee:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.appraiseeName || ''}</td>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Job title:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.appraiseeJobTitle || ''}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Length of time in current position:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.lengthInPosition || ''}</td>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Appraiser name:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;">${data.appraiserName || ''}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;"><strong>Date:</strong></td>
                            <td style="padding: 8px; border: 1px solid #000;" colspan="3">${data.appraiserDate || ''}</td>
                        </tr>
                    </table>
                    <p><strong>Current Business Needs:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.currentBusinessNeeds || ''}</p>
                    <p><strong>Record of gathered information:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.gatheredInformation || ''}</p>
                    <p><strong>Current Performance Strengths:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.currentPerformanceStrengths || ''}</p>
                    <p><strong>List the objectives which the Appraisee had agreed to achieve:</strong></p>
                    ${renderTable(data.appraiserObjectives || [], ['Objective', 'Measure/Standard', 'Score from 1 to 5', 'Comment'], true)}
                    <p><strong>Score the appraisee's capability:</strong></p>
                    ${renderCapabilityTable(data.appraiserCapabilityScores || {}, capabilityAreas)}
                    ${data.newRoleRequirements ? `
                        <p><strong>New role requirements capabilities:</strong></p>
                        ${renderCapabilityTable(data.appraiserNewRoleCapabilities || {}, newRoleAreas)}
                    ` : ''}
                    <p><strong>How the Appraisee improve:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 60px;">${data.improvementDetails || ''}</p>
                    <p><strong>Development and Training:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.developmentTraining || ''}</p>
                    ${data.training1 ? `
                        <p><strong>Training sessions:</strong></p>
                        <p>1. ${data.training1 || ''} - ${data.training1How || ''}</p>
                        ${data.training2 ? `<p>2. ${data.training2 || ''} - ${data.training2How || ''}</p>` : ''}
                        ${data.training3 ? `<p>3. ${data.training3 || ''} - ${data.training3How || ''}</p>` : ''}
                    ` : ''}
                    <p><strong>Job Description changes:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.jobDescriptionChanges || ''}</p>
                    <p><strong>Interview Notes:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.interviewNotes || ''}</p>
                    <p><strong>Appraisee's comments:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 60px;">${data.appraiseeComments || ''}</p>
                    <p><strong>Comments from the reviewer:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.reviewerComments2 || ''}</p>
                    <table style="width: 100%; border-collapse: collapse; margin: 10px 0;">
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;">
                                <strong>Signature (Appraisee):</strong>
                                ${renderStoredSignature(data.appraiseeSignature)}
                            </td>
                            <td style="padding: 8px; border: 1px solid #000;">
                                <strong>Signature (Appraiser):</strong>
                                ${renderStoredSignature(data.appraiserSignature)}
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #000;" colspan="2"><strong>Date:</strong> ${data.signatureDate || ''}</td>
                        </tr>
                    </table>
                </div>
                
                <div style="margin-bottom: 30px; border: 1px solid #ddd; padding: 16px;">
                    <h3 style="margin-top: 0;">Action Plan</h3>
                    <p><strong>Name:</strong> ${data.actionPlanName || ''}</p>
                    ${renderTable(data.actionPlanItems || [], ['Key Areas Discussed', 'Action Plan to be Followed', 'Target Date'], false)}
                    <p><strong>Comments from the reviewer:</strong></p>
                    <p style="white-space: pre-wrap; border: 1px solid #ddd; padding: 8px; min-height: 40px;">${data.reviewerComments3 || ''}</p>
                </div>
            `;
        };
        
        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>${form.formSubType} - Performance Appraisal</title>
                <style>
@page { size: A4; margin: 0; }

                    * { box-sizing: border-box; }
                    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 0; background: #fff; }
                    @media print {
                        body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
                        .page { width: 210mm; margin: 0; padding: 10mm; }
                        .section-card { page-break-inside: avoid; }
                    }
                    .page { max-width: 850px; margin: 0 auto; padding: 24px; }
                    .section-card { border: 3px solid #267FBA; border-radius: 12px; overflow: hidden; margin-bottom: 24px; }
                    .section-card.blue { border-color: #139639; }
                    .card-header { padding: 18px 24px; display: flex; justify-content: space-between; align-items: center; }
                    .card-header.green { background: linear-gradient(135deg, #139639 0%, #267FBA 100%); }
                    .card-header.blue { background: linear-gradient(135deg, #267FBA 0%, #139639 100%); }
                    .card-header h1 { color: #fff; font-size: 20px; margin: 0; letter-spacing: 2px; text-transform: uppercase; }
                    .card-header h2 { color: #fff; font-size: 16px; margin: 4px 0 0; font-weight: 800; }
                    .card-header img { height: 50px; border-radius: 50%; background: #fff; padding: 3px; }
                    .card-body { padding: 20px 24px; }
                    .info-label { font-size: 10px; font-weight: 700; color: #139639; text-transform: uppercase; margin-bottom: 3px; }
                    .info-value { font-size: 13px; font-weight: 600; color: #222; margin-bottom: 10px; }
                    h3 { color: #139639; font-size: 14px; margin: 16px 0 8px; border-bottom: 2px solid #e0e0e0; padding-bottom: 4px; }
                    h3.green { color: #267FBA; }
                    .text-block { white-space: pre-wrap; border: 1px solid #e0e0e0; border-radius: 6px; padding: 8px 10px; min-height: 36px; font-size: 12px; line-height: 1.6; margin-bottom: 12px; background: #fafafa; }
                    table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 12px; }
                    td, th { border: 1px solid #bbb; padding: 6px 8px; vertical-align: top; }
                    th { background: #e3f0f8; font-weight: 700; color: #139639; text-align: left; }
                    .cap-table td:first-child { width: 50%; }
                    .cap-table td:nth-child(2) { width: 15%; text-align: center; }
                    .sig-row { display: flex; gap: 14px; margin-top: 16px; }
                    .sig-box { flex: 1; border: 1px solid #267FBA; border-radius: 8px; padding: 12px; }
                    .sig-box.blue { border-color: #139639; }
                    .sig-label { font-size: 12px; font-weight: 800; margin-bottom: 6px; }
                    .sig-label.green { color: #267FBA; }
                    .sig-label.blue { color: #139639; }
                    .sig-img { max-width: 200px; max-height: 70px; display: block; }
                    .sig-placeholder { border: 2px dashed #ccc; border-radius: 6px; min-height: 60px; display: flex; align-items: center; justify-content: center; color: #aaa; font-size: 12px; background: #fafafa; }
                </style>
            </head>
            <body>
                <div class="page">
                    <!-- ═══ Section 1: Preparation for Appraisal ═══ -->
                    <div class="section-card">
                        <div class="card-header green">
                            <div>
                                <h1>Lets Care All</h1>
                                <h2>${form.formSubType === 'Second Year Appraisal' ? 'Preparation for Appraisal Year 2024-25' : 'Preparation for Appraisal'}</h2>
                            </div>
                            <img src="/assets/logo.png" alt="Logo" />
                        </div>
                        <div class="card-body">
                            <p style="font-size:11px;color:#666;font-style:italic;margin:0 0 12px;">This section is to be completed by the Appraisee prior to the appraisal interview.</p>
                            <div style="display:flex;gap:16px;">
                                <div style="flex:1;"><div class="info-label">Name</div><div class="info-value">${appraisalData.appraiseeName || form.staffName || '-'}</div></div>
                                <div style="flex:1;"><div class="info-label">Job Title</div><div class="info-value">${appraisalData.appraiseeJobTitle || '-'}</div></div>
                                <div style="flex:1;"><div class="info-label">Date</div><div class="info-value">${appraisalData.appraisalDate || form.dateOfReview || '-'}</div></div>
                            </div>
                            <h3>Key Responsibilities and Duties</h3>
                            <div class="text-block">${appraisalData.keyResponsibilities || ''}</div>
                            <h3>Parts of the Job Done Well</h3>
                            <div class="text-block">${appraisalData.partsDoneWell || ''}</div>
                            ${appraisalData.objectives && appraisalData.objectives.length > 0 ? `
                                <h3>Objectives</h3>
                                <table><thead><tr><th>Objective</th><th>Measure/Standard</th><th>Score (1-5)</th></tr></thead><tbody>
                                ${appraisalData.objectives.map((o: any) => `<tr><td>${o.objective || ''}</td><td>${o.measure || ''}</td><td style="text-align:center;">${o.score || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            ${appraisalData.capabilityScores && Object.keys(appraisalData.capabilityScores).length > 0 ? `
                                <h3>Self-Assessment Capability Scores</h3>
                                <table class="cap-table"><thead><tr><th>Capability Area</th><th>Score</th><th>Notes</th></tr></thead><tbody>
                                ${Object.entries(appraisalData.capabilityScores).map(([area, val]: [string, any]) => `<tr><td>${area}</td><td style="text-align:center;">${val?.score || ''}</td><td>${val?.notes || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            ${appraisalData.newRoleRequirements ? `
                                <h3 class="green">New Role Requirements: ${appraisalData.newRoleRequirements}</h3>
                                ${appraisalData.newRoleCapabilities && Object.keys(appraisalData.newRoleCapabilities).length > 0 ? `
                                    <table class="cap-table"><thead><tr><th>Capability Area</th><th>Score</th><th>Notes</th></tr></thead><tbody>
                                    ${Object.entries(appraisalData.newRoleCapabilities).map(([area, val]: [string, any]) => `<tr><td>${area}</td><td style="text-align:center;">${val?.score || ''}</td><td>${val?.notes || ''}</td></tr>`).join('')}
                                    </tbody></table>
                                ` : ''}
                            ` : ''}
                            <h3>Difficulties</h3><div class="text-block">${appraisalData.difficulties || ''}</div>
                            <h3>Support from Manager</h3><div class="text-block">${appraisalData.supportFromManager || ''}</div>
                            <h3>Training / Support Needed</h3><div class="text-block">${appraisalData.trainingNeeded || ''}</div>
                            <h3>Compliance Responsibilities: Is there any change in your DBS status?</h3><div class="text-block">${appraisalData.complianceResponsibilities || ''}</div>
                            <h3>Relationship with Managers</h3><div class="text-block">${appraisalData.relationshipWithManagers || ''}</div>
                            <h3>Relationship with Co-workers</h3><div class="text-block">${appraisalData.relationshipWithCoworkers || ''}</div>
                            <h3>Career Goals (2 Years)</h3><div class="text-block">${appraisalData.careerGoals2Years || ''}</div>
                            ${appraisalData.careerGoals5Years ? `<h3>Career Goals (5 Years)</h3><div class="text-block">${appraisalData.careerGoals5Years}</div>` : ''}
                            <h3>Other Points</h3><div class="text-block">${appraisalData.otherPoints || ''}</div>
                            <h3>Comments from the reviewer</h3><div class="text-block">${appraisalData.reviewerComments1 || ''}</div>
                        </div>
                    </div>

                    <!-- ═══ Section 2: Performance Appraisal Form ═══ -->
                    <div class="section-card blue">
                        <div class="card-header blue">
                            <div>
                                <h1>Lets Care All</h1>
                                <h2>Performance Appraisal Form</h2>
                            </div>
                            <img src="/assets/logo.png" alt="Logo" />
                        </div>
                        <div class="card-body">
                            <p style="font-size:11px;color:#666;font-style:italic;margin:0 0 12px;">This section is to be completed by the Appraiser prior to the appraisal interview.</p>
                            <div style="display:flex;gap:16px;flex-wrap:wrap;">
                                <div style="flex:1;min-width:180px;"><div class="info-label">Appraisee</div><div class="info-value">${appraisalData.appraiseeName || form.staffName || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Job Title</div><div class="info-value">${appraisalData.appraiseeJobTitle || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Length in Position</div><div class="info-value">${appraisalData.lengthInPosition || '-'}</div></div>
                            </div>
                            <div style="display:flex;gap:16px;flex-wrap:wrap;">
                                <div style="flex:1;min-width:180px;"><div class="info-label">Appraiser</div><div class="info-value">${appraisalData.appraiserName || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Appraiser Job Title</div><div class="info-value">${appraisalData.appraiserJobTitle || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Date</div><div class="info-value">${appraisalData.appraiserDate || '-'}</div></div>
                            </div>
                            <h3>Current Business Needs</h3><div class="text-block">${appraisalData.currentBusinessNeeds || ''}</div>
                            <h3>Gathered Information</h3><div class="text-block">${appraisalData.gatheredInformation || ''}</div>
                            <h3>Current Performance Strengths</h3><div class="text-block">${appraisalData.currentPerformanceStrengths || ''}</div>
                            ${appraisalData.appraiserObjectives && appraisalData.appraiserObjectives.length > 0 ? `
                                <h3>Appraiser Objectives</h3>
                                <table><thead><tr><th>Objective</th><th>Measure/Standard</th><th>Score</th><th>Comment</th></tr></thead><tbody>
                                ${appraisalData.appraiserObjectives.map((o: any) => `<tr><td>${o.objective || ''}</td><td>${o.measure || ''}</td><td style="text-align:center;">${o.score || ''}</td><td>${o.comment || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            ${appraisalData.appraiserCapabilityScores && Object.keys(appraisalData.appraiserCapabilityScores).length > 0 ? `
                                <h3>Appraiser Capability Scores</h3>
                                <table class="cap-table"><thead><tr><th>Capability Area</th><th>Score</th><th>Notes</th></tr></thead><tbody>
                                ${Object.entries(appraisalData.appraiserCapabilityScores).map(([area, val]: [string, any]) => `<tr><td>${area}</td><td style="text-align:center;">${val?.score || ''}</td><td>${val?.notes || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            ${appraisalData.appraiserNewRoleCapabilities && Object.keys(appraisalData.appraiserNewRoleCapabilities).length > 0 ? `
                                <h3 class="green">New Role Capabilities (Appraiser)</h3>
                                <table class="cap-table"><thead><tr><th>Capability Area</th><th>Score</th><th>Notes</th></tr></thead><tbody>
                                ${Object.entries(appraisalData.appraiserNewRoleCapabilities).map(([area, val]: [string, any]) => `<tr><td>${area}</td><td style="text-align:center;">${val?.score || ''}</td><td>${val?.notes || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            <h3>How the Appraisee Can Improve</h3><div class="text-block">${appraisalData.improvementDetails || ''}</div>
                            <h3>Development and Training</h3><div class="text-block">${appraisalData.developmentTraining || ''}</div>
                            ${appraisalData.training1 ? `
                                <h3>Training Sessions</h3>
                                <table><thead><tr><th>Training</th><th>How Achieved</th></tr></thead><tbody>
                                <tr><td>${appraisalData.training1 || ''}</td><td>${appraisalData.training1How || ''}</td></tr>
                                ${appraisalData.training2 ? `<tr><td>${appraisalData.training2}</td><td>${appraisalData.training2How || ''}</td></tr>` : ''}
                                ${appraisalData.training3 ? `<tr><td>${appraisalData.training3}</td><td>${appraisalData.training3How || ''}</td></tr>` : ''}
                                </tbody></table>
                            ` : ''}
                            <h3>Job Description Changes</h3><div class="text-block">${appraisalData.jobDescriptionChanges || ''}</div>
                            <h3>Interview Notes</h3><div class="text-block">${appraisalData.interviewNotes || ''}</div>
                            <h3>Appraisee's Comments</h3><div class="text-block">${appraisalData.appraiseeComments || ''}</div>
                            <h3>Comments from the reviewer</h3><div class="text-block">${appraisalData.reviewerComments2 || ''}</div>

                            <!-- Signatures -->
                            <div style="border-top:2px solid #267FBA;padding-top:16px;margin-top:20px;">
                                <p style="text-align:center;font-style:italic;font-size:12px;color:#666;">I hereby confirm that this is a fair and accurate representation of the appraisal discussion.</p>
                                <div class="sig-row">
                                    <div class="sig-box">
                                        <div class="sig-label green">Signature (Appraisee)</div>
                                        ${renderStoredSignature(appraisalData.appraiseeSignature)}
                                    </div>
                                    <div class="sig-box blue">
                                        <div class="sig-label blue">Signature (Appraiser)</div>
                                        ${renderStoredSignature(appraisalData.appraiserSignature)}
                                    </div>
                                </div>
                                <div style="margin-top:8px;"><div class="info-label">Date</div><div class="info-value">${appraisalData.signatureDate || ''}</div></div>
                            </div>
                        </div>
                    </div>

                    <!-- ═══ Section 3: Action Plan ═══ -->
                    <div class="section-card">
                        <div class="card-header green">
                            <div>
                                <h1>Lets Care All</h1>
                                <h2>Action Plan</h2>
                            </div>
                            <img src="/assets/logo.png" alt="Logo" />
                        </div>
                        <div class="card-body">
                            <p style="font-size:11px;color:#666;margin:0 0 10px;">Agree a plan for the forthcoming year.</p>
                            <div class="info-label">Name</div><div class="info-value">${appraisalData.actionPlanName || ''}</div>
                            ${appraisalData.actionPlanItems && appraisalData.actionPlanItems.length > 0 ? `
                                <table><thead><tr><th>Key Areas Discussed</th><th>Action Plan to Follow</th><th>Target Date</th></tr></thead><tbody>
                                ${appraisalData.actionPlanItems.map((item: any) => `<tr><td>${item.keyArea || ''}</td><td>${item.actionPlan || ''}</td><td>${item.targetDate || ''}</td></tr>`).join('')}
                                </tbody></table>
                            ` : ''}
                            <h3>Comments from the reviewer</h3><div class="text-block">${appraisalData.reviewerComments3 || ''}</div>
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
        return htmlContent;
    } else if (form.formType === 'supervision' && (form.formSubType === '1st Year 6th Month' || form.formSubType === '2nd Year 6th Month')) {
        // Parse the supervision data from documentationComments
        let supervisionData: any = {};
        if (form.documentationComments) {
            try {
                const parsed = JSON.parse(form.documentationComments);
                // Check if data is stored as { type: 'supervision', data: {...} }
                if (parsed.type === 'supervision' && parsed.data) {
                    supervisionData = parsed.data;
                } else if (parsed.type === 'supervision') {
                    // If type is supervision but no data property, use the parsed object directly
                    supervisionData = parsed;
                } else {
                    // Otherwise, use the parsed object directly (for backward compatibility)
                    supervisionData = parsed;
                }
            } catch (e) {
                console.error('Failed to parse supervision data', e);
            }
        }
        
        const d = supervisionData;
        const is2ndYear = form.formSubType === '2nd Year 6th Month';

        // Build question/answer pairs dynamically
        const qaPairs: Array<{q: string; a: string}> = [];
        if (is2ndYear) {
            qaPairs.push({ q: 'Actions from the previous work performance reviews', a: d.agreedActionsLastReview || '' });
            qaPairs.push({ q: 'What has been my biggest achievement since my last supervision?', a: d.biggestAchievement || '' });
            qaPairs.push({ q: "How do I continue to demonstrate the organisation's values in my everyday work?", a: d.organisationValues || '' });
            qaPairs.push({ q: 'What challenges have I faced since my last supervision, and how have I managed and overcome them?', a: d.challengesFaced || '' });
            qaPairs.push({ q: 'Are there any challenges that remain? If so, what do I need to help me overcome them?', a: d.remainingChallenges || '' });
            qaPairs.push({ q: 'What learning and development have I done since my last supervision, and how have I put this learning into practice? Include information about any future learning opportunities.', a: d.learningAndDevelopment || '' });
            qaPairs.push({ q: 'What do I want to achieve before my next supervision?', a: d.goalsBeforeNextSupervision || '' });
        } else {
            qaPairs.push({ q: 'Review of Previous Actions / Supervision Topics', a: d.agreedActionsLastReview || '' });
            qaPairs.push({ q: 'How did you find your role as a care staff member, and what have you learned?', a: d.roleExperience || '' });
            qaPairs.push({ q: 'What new skills have I used as a care staff member?', a: d.newSkillsUsed || '' });
            qaPairs.push({ q: 'What challenges have I faced since my last review, and how have I managed and overcome them?', a: d.challengesFaced || '' });
            qaPairs.push({ q: 'How do I continue to apply the knowledge I gained from training and qualifications I have achieved in my everyday work?', a: d.trainingImplementation || '' });
            qaPairs.push({ q: 'What do I want to learn for my personal development, and how can I put this learning into practice?', a: d.personalDevelopment || '' });
            qaPairs.push({ q: 'What do I want to achieve before my next supervision?', a: d.goalsBeforeNextSupervision || '' });
        }
        qaPairs.push({ q: 'Feedback from supervisor:', a: d.supervisorFeedback || '' });
        qaPairs.push({ q: 'Other areas of discussion:', a: d.otherDiscussionAreas || '' });
        qaPairs.push({ q: 'Agreed actions:', a: d.agreedActions || '' });

        const qaHTML = qaPairs.map(p => `
            <h3>${p.q}</h3>
            <div class="text-block">${p.a}</div>
        `).join('');

        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>${form.formSubType} - Supervision</title>
                <style>
@page { size: A4; margin: 0; }

                    * { box-sizing: border-box; }
                    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 0; background: #fff; }
                    @media print {
                        body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
                        .page { width: 210mm; margin: 0; padding: 10mm; }
                    }
                    .page { max-width: 850px; margin: 0 auto; padding: 24px; }
                    .section-card { border: 3px solid #267FBA; border-radius: 12px; overflow: hidden; }
                    .card-header { padding: 18px 24px; display: flex; justify-content: space-between; align-items: center; background: linear-gradient(135deg, #139639 0%, #267FBA 100%); }
                    .card-header h1 { color: #fff; font-size: 20px; margin: 0; letter-spacing: 2px; text-transform: uppercase; }
                    .card-header h2 { color: #fff; font-size: 16px; margin: 4px 0 0; font-weight: 800; }
                    .card-header .sub { color: rgba(255,255,255,0.8); font-size: 12px; margin-top: 2px; }
                    .card-header img { height: 50px; border-radius: 50%; background: #fff; padding: 3px; }
                    .card-body { padding: 20px 24px; }
                    .info-label { font-size: 10px; font-weight: 700; color: #139639; text-transform: uppercase; margin-bottom: 3px; }
                    .info-value { font-size: 13px; font-weight: 600; color: #222; margin-bottom: 10px; }
                    h3 { color: #139639; font-size: 13px; margin: 16px 0 6px; border-bottom: 2px solid #e0e0e0; padding-bottom: 4px; }
                    .text-block { white-space: pre-wrap; border: 1px solid #e0e0e0; border-radius: 6px; padding: 8px 10px; min-height: 32px; font-size: 12px; line-height: 1.6; margin-bottom: 10px; background: #fafafa; }
                    .sig-row { display: flex; gap: 14px; margin-top: 16px; }
                    .sig-box { flex: 1; border: 1px solid #267FBA; border-radius: 8px; padding: 12px; }
                    .sig-box.blue { border-color: #139639; }
                    .sig-label { font-size: 12px; font-weight: 800; margin-bottom: 6px; }
                    .sig-label.green { color: #267FBA; }
                    .sig-label.blue { color: #139639; }
                    .sig-img { max-width: 200px; max-height: 70px; display: block; }
                    .sig-placeholder { border: 2px dashed #ccc; border-radius: 6px; min-height: 60px; display: flex; align-items: center; justify-content: center; color: #aaa; font-size: 12px; background: #fafafa; }
                </style>
            </head>
            <body>
                <div class="page">
                    <div class="section-card">
                        <div class="card-header">
                            <div>
                                <h1>Lets Care All</h1>
                                <h2>One to One Supervision Recording Form</h2>
                                <div class="sub">${form.formSubType}</div>
                            </div>
                            <img src="/assets/logo.png" alt="Logo" />
                        </div>
                        <div class="card-body">
                            <div style="display:flex;gap:14px;flex-wrap:wrap;">
                                <div style="flex:1;min-width:180px;"><div class="info-label">Supervisee</div><div class="info-value">${d.superviseeName || form.staffName || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Supervisor</div><div class="info-value">${d.supervisorName || '-'}</div></div>
                            </div>
                            <div style="display:flex;gap:14px;flex-wrap:wrap;">
                                <div style="flex:1;min-width:180px;"><div class="info-label">Date</div><div class="info-value">${d.supervisionDate || form.dateOfReview || '-'}</div></div>
                                <div style="flex:1;min-width:180px;"><div class="info-label">Frequency</div><div class="info-value">${d.supervisionFrequency || '-'}</div></div>
                            </div>

                            <hr style="border:none;border-top:2px solid #139639;margin:16px 0;" />

                            ${qaHTML}

                            <!-- Signatures -->
                            <div style="border-top:2px solid #267FBA;padding-top:16px;margin-top:20px;">
                                <div class="sig-row">
                                    <div class="sig-box">
                                        <div class="sig-label green">Supervisee Signed</div>
                                        <div class="info-label">Name</div><div class="info-value">${d.superviseeName || form.staffName || ''}</div>
                                        ${renderStoredSignature(d.superviseeSignature || form.careStaffSignature)}
                                        <div style="margin-top:6px;"><div class="info-label">Date</div><div class="info-value">${d.superviseeSignatureDate || form.careStaffDate || '-'}</div></div>
                                    </div>
                                    <div class="sig-box blue">
                                        <div class="sig-label blue">Supervisor Signed</div>
                                        <div class="info-label">Name</div><div class="info-value">${d.supervisorName || ''}</div>
                                        ${renderStoredSignature(d.supervisorSignature || form.reviewerSignature)}
                                        <div style="margin-top:6px;"><div class="info-label">Date</div><div class="info-value">${d.supervisorSignatureDate || form.reviewerDate || '-'}</div></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
        return htmlContent;
    } else {
        // ── Branded Employment Review Download ──
        const gradeLabel = (g: string) => g === '4' ? 'Excellent' : g === '3' ? 'Good' : g === '2' ? 'Below Average' : g === '1' ? 'Poor' : '';
        const gradeColor = (g: string) => g === '4' ? '#267FBA' : g === '3' ? '#139639' : g === '2' ? '#F57C00' : g === '1' ? '#C62828' : '#999';
        const renderGradeCircles = (grade: string) => [1,2,3,4].map(n => {
            const sel = grade === String(n);
            return `<span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;margin-right:6px;font-weight:800;font-size:13px;border:${sel ? 'none' : '1.5px solid #ccc'};background:${sel ? gradeColor(String(n)) : '#f5f5f5'};color:${sel ? '#fff' : '#999'};">${n}</span>`;
        }).join('');
        const printLayout = getEmploymentReviewLayout(form.formSubType);
        const thirdMonthStored = printLayout ? unpackThirdMonthDocumentation(form.documentationComments) : null;
        const printDocumentation = thirdMonthStored ? thirdMonthStored.documentation : (form.documentationComments || '');
        const printDocLabel = printLayout ? printLayout.docLabel : 'Check that all documentation is complete and add comments here:';
        const printGradeInstruction = printLayout ? printLayout.instruction : 'For the following areas please grade each section from 1–4 (1 poor, 2 below average, 3 good and 4 excellent)';
        const printReasonLabel = printLayout ? printLayout.reasonLabel : 'Comments from the reviewer:';
        const printReasonsLabel = printLayout ? printLayout.reasonsLabel : 'State reasons, and period of review:';
        const printRecommendLabel = printLayout?.recommendLabel || DEFAULT_RECOMMEND_LABEL;
        const slotValue = (slot: string) => {
            if (slot === 'job') return { grade: form.jobPerformanceGrade || '', comment: form.jobPerformanceReason || '' };
            if (slot === 'training') return { grade: form.trainingDevelopmentGrade || '', comment: form.trainingDevelopmentReason || '' };
            if (slot === 'communication') return { grade: form.communicationSkillsGrade || '', comment: form.communicationSkillsReason || '' };
            if (slot === 'attendance') return { grade: form.attendancePunctualityGrade || '', comment: form.attendancePunctualityReason || '' };
            if (slot === 'extra1') return { grade: thirdMonthStored?.extra.familiesGrade || '', comment: thirdMonthStored?.extra.familiesComment || '' };
            if (slot === 'extra3') return { grade: thirdMonthStored?.extra.extra3Grade || '', comment: thirdMonthStored?.extra.extra3Comment || '' };
            if (slot === 'extra4') return { grade: thirdMonthStored?.extra.extra4Grade || '', comment: thirdMonthStored?.extra.extra4Comment || '' };
            return { grade: thirdMonthStored?.extra.timekeepingGrade || '', comment: thirdMonthStored?.extra.timekeepingComment || '' };
        };
        const printGrades = printLayout
            ? printLayout.grades.map((item) => ({ label: item.label, ...slotValue(item.slot) }))
            : [
                { label: 'Overall work performance', grade: form.jobPerformanceGrade || '', comment: form.jobPerformanceReason || '' },
                { label: 'Progress in training/induction', grade: form.trainingDevelopmentGrade || '', comment: form.trainingDevelopmentReason || '' },
                { label: 'Team-working performance', grade: form.communicationSkillsGrade || '', comment: form.communicationSkillsReason || '' },
                { label: 'Attendance performance', grade: form.attendancePunctualityGrade || '', comment: form.attendancePunctualityReason || '' },
            ];
        const printGradeHtml = printGrades.map((item) => `
            <div class="grade-item">
                <div class="grade-item-label">${item.label}</div>
                ${renderGradeCircles(item.grade)}
                ${item.comment ? `<div style="margin-top:8px;"><div style="font-size:11px;font-weight:700;color:#139639;margin-bottom:4px;">${printReasonLabel}</div><div style="font-size:12px;white-space:pre-wrap;border:1px solid #e0e0e0;border-radius:6px;padding:8px;background:#fafafa;">${item.comment}</div></div>` : ''}
            </div>
        `).join('');

        const escapePrint = (value: string) => value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const printSignatureHtml = (signature: string | undefined, date: string | undefined, _alt: string) => {
            const dateText = date
                ? new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
                : '';
            const signatureHtml = renderStoredSignature(signature);
            const typed = typeof signature === 'string' && signature.trim().length > 0 && !signature.startsWith('data:image');
            if (typed) {
                return `<div class="sig-typed-row">${signatureHtml}${dateText ? `<span class="sig-date-beside">${escapePrint(dateText)}</span>` : ''}</div>`;
            }
            return `${signatureHtml}${dateText ? `<div class="sig-date">${escapePrint(dateText)}</div>` : ''}`;
        };

        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>${form.formSubType} Employment Review - ${form.staffName}</title>
                <style>
@page { size: A4; margin: 0; }

                    * { box-sizing: border-box; }
                    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 0; background: #fff; }
                    @media print {
                        body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
                        .page { width: 210mm; min-height: 297mm; margin: 0; padding: 14mm; }
                    }
                    .page { max-width: 800px; margin: 0 auto; padding: 30px; }
                    .form-border { border: 3px solid #267FBA; border-radius: 12px; overflow: hidden; }
                    .form-header { background: linear-gradient(135deg, #139639 0%, #267FBA 100%); padding: 22px 28px; display: flex; justify-content: space-between; align-items: center; }
                    .form-header h1 { color: #fff; font-size: 22px; margin: 0; letter-spacing: 2px; text-transform: uppercase; }
                    .form-header h2 { color: #fff; font-size: 17px; margin: 6px 0 0; font-weight: 800; }
                    .form-header img { height: 55px; border-radius: 50%; background: #fff; padding: 4px; }
                    .form-body { padding: 28px; }
                    .info-box { border: 1px solid #139639; border-radius: 8px; padding: 12px 16px; margin-bottom: 14px; }
                    .info-label { font-size: 11px; font-weight: 700; color: #139639; text-transform: uppercase; margin-bottom: 4px; }
                    .info-value { font-size: 15px; font-weight: 700; color: #222; }
                    .info-row { display: flex; gap: 14px; }
                    .info-row > div { flex: 1; }
                    .doc-box { border: 1px solid #267FBA; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; background: #f8fdf8; }
                    .doc-label { font-size: 11px; font-weight: 700; color: #267FBA; text-transform: uppercase; margin-bottom: 6px; }
                    .grade-instruction { background: linear-gradient(135deg, #e3f0f8 0%, #e6f5eb 100%); border: 1px solid #b8d4ea; border-radius: 8px; padding: 10px 14px; text-align: center; font-size: 13px; font-weight: 700; color: #139639; margin-bottom: 16px; }
                    .grade-row { display: flex; gap: 14px; margin-bottom: 14px; }
                    .grade-item { flex: 1; border: 1px solid #139639; border-radius: 8px; padding: 12px 14px; }
                    .grade-item-label { font-size: 13px; font-weight: 700; color: #333; margin-bottom: 8px; }
                    .recommend-box { border: 2px solid #139639; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; }
                    .recommend-box.yes { border-color: #267FBA; background: #f1f8f1; }
                    .recommend-box.no { border-color: #C62828; background: #fff5f5; }
                    .recommend-badge { display: inline-block; padding: 6px 18px; border-radius: 6px; font-weight: 800; font-size: 14px; color: #fff; }
                    .sig-row { display: flex; gap: 14px; margin-top: 16px; }
                    .sig-box { flex: 1; border: 1px solid #267FBA; border-radius: 8px; padding: 14px; }
                    .sig-box.reviewer { border-color: #139639; }
                    .sig-label { font-size: 13px; font-weight: 800; margin-bottom: 8px; }
                    .sig-label.staff { color: #267FBA; }
                    .sig-label.reviewer { color: #139639; }
                    .sig-img { max-width: 200px; max-height: 80px; display: block; }
                    .sig-placeholder { border: 2px dashed #ccc; border-radius: 6px; min-height: 70px; display: flex; align-items: center; justify-content: center; color: #aaa; font-size: 13px; background: #fafafa; }
                    .sig-date { font-size: 11px; color: #888; margin-top: 6px; }
                    .sig-typed-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
                    .sig-typed { flex: 1; }
                    .sig-date-beside { font-size: 12px; color: #444; white-space: nowrap; padding-bottom: 2px; }
                    hr.green { border: none; border-top: 2px solid #267FBA; margin: 18px 0; }
                    hr.blue { border: none; border-top: 2px solid #139639; margin: 18px 0; }
                </style>
            </head>
            <body>
                <div class="page">
                    <div class="form-border">
                        <div class="form-header">
                            <div>
                                <h1>Lets Care All</h1>
                                <h2>${form.formSubType} Employment Review</h2>
                            </div>
                            <img src="/assets/logo.png" alt="Logo" />
                        </div>
                        <div class="form-body">
                            <div class="info-row">
                                <div class="info-box"><div class="info-label">Staff Name</div><div class="info-value">${form.staffName || '-'}</div></div>
                                <div class="info-box"><div class="info-label">Start Date</div><div class="info-value">${form.startDate ? new Date(form.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</div></div>
                            </div>
                            <div class="info-box"><div class="info-label">Date of Review</div><div class="info-value">${form.dateOfReview ? new Date(form.dateOfReview).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</div></div>

                            ${printDocumentation && !printDocumentation.startsWith('{') ? `
                                <div class="doc-box">
                                    <div class="doc-label">${printDocLabel}</div>
                                    <div style="font-size:13px;white-space:pre-wrap;line-height:1.7;">${printDocumentation}</div>
                                </div>
                            ` : ''}

                            <div class="grade-instruction">${printGradeInstruction}</div>

                            <div class="grade-row" style="flex-wrap:wrap;">
                                ${printGradeHtml}
                            </div>

                            <hr class="green" />

                            <div class="recommend-box ${form.recommendedForReview === 'YES' ? 'yes' : form.recommendedForReview === 'NO' ? 'no' : ''}">
                                <div style="font-size:13px;font-weight:800;color:#333;margin-bottom:8px;">${printRecommendLabel}</div>
                                <span class="recommend-badge" style="background:${form.recommendedForReview === 'YES' ? '#267FBA' : form.recommendedForReview === 'NO' ? '#C62828' : '#999'};">${form.recommendedForReview || 'Not specified'}</span>
                                ${form.reviewReasons ? `
                                    <div style="margin-top:12px;padding:10px;background:rgba(255,255,255,0.8);border-radius:6px;border-left:3px solid #139639;">
                                        <div style="font-size:11px;font-weight:700;color:#139639;margin-bottom:4px;">${printReasonsLabel}</div>
                                        <div style="font-size:13px;white-space:pre-wrap;">${form.reviewReasons}</div>
                                    </div>
                                ` : ''}
                            </div>

                            <hr class="blue" />

                            <div class="sig-row">
                                <div class="sig-box">
                                    <div class="sig-label staff">Sign and Date (Care Staff)</div>
                                    ${printSignatureHtml(form.careStaffSignature, form.careStaffDate, 'Care Staff Signature')}
                                </div>
                                <div class="sig-box reviewer">
                                    <div class="sig-label reviewer">Sign and Date (Reviewer)</div>
                                    ${printSignatureHtml(form.reviewerSignature, form.reviewerDate, 'Reviewer Signature')}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
        return htmlContent;
    }
}
