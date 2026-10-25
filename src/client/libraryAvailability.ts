/** Player-facing summary; full import diagnostics remain available separately. */
export function availabilitySummary(reason: string | undefined): string {
 const source=reason??'';
 const issues:string[]=[];
 if(/signal model|signal.*semantics|signal.*support/i.test(source))issues.push('Full-route signal behavior needs support');
 if(/timetable|schedule|arrival|departure.*time/i.test(source))issues.push('The source timetable needs conversion');
 if(/unresolved asset|missing texture|missing scenery|undeclared freeobj|asset bindings/i.test(source))issues.push('Some scenery or exterior assets are missing');
 if(/missing sound|missing recording/i.test(source))issues.push('Some source recordings are missing');
 if(/panel|native|plugin|typed source cab/i.test(source))issues.push('Cab and native train features need compatibility work');
 if(/turnback|siding|operational start/i.test(source))issues.push('The driving start needs an explicit decision');
 if(!issues.length||(/required command|\[train\]|tokenization|normalization|malformed expression/i.test(source)&&!issues.some(issue=>issue.includes('signal'))))issues.push('Source route features need compatibility work');
 return issues.join('. ')+'.';
}
