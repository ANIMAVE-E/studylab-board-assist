package in.neotech.studylab.board.nativeapp;
import android.content.Context; import android.graphics.*; import android.view.View;
/** Vector line icons matching Excalidraw/Assist reference (no emoji glyphs). 24-unit grid. */
public class IconView extends View {
  public String name; public int color=0xFF1B1B1F; public float stroke=1.5f;
  private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Path q=new Path(); // reused: onDraw must not allocate (toolbar redraws on every tool switch)
  public IconView(Context c,String name,int color){super(c);this.name=name;this.color=color;
    // The tappable parent cell carries the label; announcing the icon too would double-read.
    setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); setFocusable(false);}
  public void setColor(int c){if(color!=c){color=c;invalidate();}}
  float u(float v){return v*getWidth()/24f;}
  void line(Canvas cv,float x1,float y1,float x2,float y2){cv.drawLine(u(x1),u(y1),u(x2),u(y2),p);}
  void rect(Canvas cv,float x,float y,float w,float h,float r){cv.drawRoundRect(u(x),u(y),u(x+w),u(y+h),u(r),u(r),p);}
  void circ(Canvas cv,float x,float y,float r){cv.drawCircle(u(x),u(y),u(r),p);}
  void path(Canvas cv,float...pts){q.reset();q.moveTo(u(pts[0]),u(pts[1]));for(int i=2;i<pts.length;i+=2)q.lineTo(u(pts[i]),u(pts[i+1]));cv.drawPath(q,p);}
  void quad(Canvas cv,float x1,float y1,float cx,float cy,float x2,float y2){q.reset();q.moveTo(u(x1),u(y1));q.quadTo(u(cx),u(cy),u(x2),u(y2));cv.drawPath(q,p);}
  float strokeFor(String n){switch(n){case "hand":case "select":case "pencil":case "laser":case "undo":case "redo":case "image":case "attach":case "mic":case "send":return 1.25f;case "meta":return 2.2f;case "globe":case "robot":return 1.9f;default:return 1.5f;}}
  void spark(Canvas cv,float cx,float cy,float r){q.reset();q.moveTo(u(cx),u(cy-r));q.quadTo(u(cx+r*.18f),u(cy-r*.18f),u(cx+r),u(cy));q.quadTo(u(cx+r*.18f),u(cy+r*.18f),u(cx),u(cy+r));q.quadTo(u(cx-r*.18f),u(cy+r*.18f),u(cx-r),u(cy));q.quadTo(u(cx-r*.18f),u(cy-r*.18f),u(cx),u(cy-r));cv.drawPath(q,p);}
  @Override protected void onDraw(Canvas cv){
    p.setColor(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(u(strokeFor(name)));p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
    switch(name){
      case "menu": line(cv,4,6,20,6);line(cv,4,12,20,12);line(cv,4,18,20,18);break;
      case "library": rect(cv,4,4,16,16,2);line(cv,15,4,15,20);break;
      case "stars": p.setStyle(Paint.Style.FILL);spark(cv,10,10,6);spark(cv,18,17,3.4f);break;
      case "hand": path(cv,8,11,8,5.5f,10,5.5f,10,10,11,4.8f,13,4.8f,13,10,14,5.2f,16,5.2f,16,11,17.5f,8,19,9.5f,17,15,17,19,12,19,8,15.5f,8,11);break;
      case "select": path(cv,6,3,18,12,12.5f,13.5f,15,20,12,21,9.5f,14.5f,6,18,6,3);break; // official hollow cursor arrow
      case "pencil": path(cv,4,20,5,15,16,4,20,8,9,19,4,20);line(cv,14,6,18,10);break;
      case "diamond": path(cv,12,3,21,12,12,21,3,12,12,3);break;
      case "rect": rect(cv,4,4,16,16,2);break;
      case "arrow": line(cv,5,12,19,12);path(cv,15,7,19,12,15,17);break;
      case "text": path(cv,4,20,10,4,14,4,20,20);line(cv,7,15,17,15);line(cv,3,20,7,20);line(cv,17,20,21,20);break;
      case "more": p.setStyle(Paint.Style.FILL);circ(cv,12,5,1.6f);circ(cv,12,12,1.6f);circ(cv,12,19,1.6f);break;
      case "dots": p.setStyle(Paint.Style.FILL);circ(cv,5,12,1.8f);circ(cv,12,12,1.8f);circ(cv,19,12,1.8f);break;
      case "undo": path(cv,8,5,4,9,8,13);quad(cv,4,9,14,6,18,12);quad(cv,18,12,19,16,16,19);break;
      case "redo": path(cv,16,5,20,9,16,13);quad(cv,20,9,10,6,6,12);quad(cv,6,12,5,16,8,19);break;
      case "image": rect(cv,3,5,18,14,2);circ(cv,8.5f,10,1.6f);path(cv,4,18,10,12,14,16,17,13,21,17);break;
      case "sticky": path(cv,5,4,15,4,19,8,19,20,5,20,5,4);path(cv,15,4,15,8,19,8);break;
      case "frame": line(cv,7,3,7,21);line(cv,17,3,17,21);line(cv,3,7,21,7);line(cv,3,17,21,17);break;
      case "embed": path(cv,9,6,4,12,9,18);path(cv,15,6,20,12,15,18);break;
      case "shape": circ(cv,9,9,5);rect(cv,11,11,9,9,1.5f);break;
      case "laser": path(cv,5,19,14,10);path(cv,14,4,15,8,19,7,16,10,19,13,15,12,14,16,13,12,9,13,12,10,9,7,13,8,14,4);break;
      case "bucket": path(cv,5,11,12,4,19,11,12,18,5,11);p.setStyle(Paint.Style.FILL);circ(cv,19,19,1.6f);break;
      case "ellipse": circ(cv,12,12,9);break;
      case "line": line(cv,4,12,20,12);break;
      case "eraser": path(cv,7,20,4,17,14,5,19,10,10,20,7,20);line(cv,10,20,19,20);line(cv,9,11,14,16);break;
      case "share": circ(cv,6,12,2.6f);circ(cv,17,5.5f,2.6f);circ(cv,17,18.5f,2.6f);line(cv,8.3f,10.8f,14.7f,6.7f);line(cv,8.3f,13.2f,14.7f,17.3f);break;
      case "theme": path(cv,20,14.5f,15.5f,19,9,19,4.5f,14.5f,4.5f,9,9,4.5f,14.5f,4.5f,12,8,14,11,17,12,20,14.5f);break;
      case "trash": line(cv,4,7,20,7);path(cv,6,7,7,20,17,20,18,7);path(cv,9,7,10,4,14,4,15,7);line(cv,10,11,10,16);line(cv,14,11,14,16);break;
      case "diagram": circ(cv,7,7,3);circ(cv,17,7,3);circ(cv,12,17,3);line(cv,10,7,14,7);line(cv,8,10,11,14);line(cv,16,10,13,14);break;
      case "mermaid": p.setStyle(Paint.Style.FILL);spark(cv,12,12,8);break;
      case "attach": q.reset();q.moveTo(u(19),u(11));q.lineTo(u(11.5f),u(18.5f));q.quadTo(u(8),u(21),u(5.8f),u(18.8f));q.quadTo(u(3.8f),u(16.8f),u(6),u(14.5f));q.lineTo(u(14),u(6.5f));q.quadTo(u(16.5f),u(4.2f),u(18.6f),u(6.2f));q.quadTo(u(20.4f),u(8),u(18.2f),u(10.4f));q.lineTo(u(10.5f),u(17.5f));cv.drawPath(q,p);break;
      case "mic": rect(cv,9,3,6,11,3);path(cv,5,11,5,14,12,19,19,14,19,11);line(cv,12,19,12,22);break;
      case "send": line(cv,12,19,12,5);path(cv,6,11,12,5,18,11);break;
      case "gear": { // exact 8-tooth gear polygon from boardpage.js §5
        float[] pts={8.94f,4.61f,10.13f,4.22f,10.03f,1.38f,13.97f,1.38f,13.87f,4.22f,15.06f,4.61f,16.18f,5.18f,18.12f,3.10f,20.90f,5.88f,18.82f,7.82f,19.39f,8.94f,19.78f,10.13f,22.62f,10.03f,22.62f,13.97f,19.78f,13.87f,19.39f,15.06f,18.82f,16.18f,20.90f,18.12f,18.12f,20.90f,16.18f,18.82f,15.06f,19.39f,13.87f,19.78f,13.97f,22.62f,10.03f,22.62f,10.13f,19.78f,8.94f,19.39f,7.82f,18.82f,5.88f,20.90f,3.10f,18.12f,5.18f,16.18f,4.61f,15.06f,4.22f,13.87f,1.38f,13.97f,1.38f,10.03f,4.22f,10.13f,4.61f,8.94f,5.18f,7.82f,3.10f,5.88f,5.88f,3.10f,7.82f,5.18f};
        q.reset();q.setFillType(Path.FillType.EVEN_ODD);
        q.moveTo(u(pts[0]),u(pts[1]));
        for(int i=2;i<pts.length;i+=2)q.lineTo(u(pts[i]),u(pts[i+1]));
        q.close();
        q.addCircle(u(12),u(12),u(3.7f),Path.Direction.CCW);
        p.setStyle(Paint.Style.FILL_AND_STROKE);p.setStrokeWidth(u(0.5f));
        cv.drawPath(q,p);break; }
      case "globe": p.setStrokeWidth(u(1.9f));circ(cv,12,12,9);line(cv,3,12,21,12);cv.drawOval(u(7.5f),u(3),u(16.5f),u(21),p);break;
      case "meta": p.setStrokeWidth(u(2.3f));q.reset();q.moveTo(u(12),u(12));q.cubicTo(u(9),u(6.5f),u(3.5f),u(6.5f),u(3.5f),u(12));q.cubicTo(u(3.5f),u(17.5f),u(9),u(17.5f),u(12),u(12));q.cubicTo(u(15),u(6.5f),u(20.5f),u(6.5f),u(20.5f),u(12));q.cubicTo(u(20.5f),u(17.5f),u(15),u(17.5f),u(12),u(12));cv.drawPath(q,p);break;
      case "check": path(cv,5,13,10,18,19,6);break;
      case "close": line(cv,6,6,18,18);line(cv,18,6,6,18);break;
      case "folder": path(cv,3,7,9,7,11,9,21,9,21,19,3,19,3,7);break;
      case "help": circ(cv,12,12,9);path(cv,9.5f,9,12,6.5f,14.5f,9,12,12,12,15);p.setStyle(Paint.Style.FILL);circ(cv,12,18,1.2f);break;
      case "gemini": p.setStyle(Paint.Style.FILL);spark(cv,12,12,9);break;
      case "claude": for(int i=0;i<8;i++){double a=i*Math.PI/4;line(cv,12,12,(float)(12+8*Math.cos(a)),(float)(12+8*Math.sin(a)));}break;
      case "openai": for(int i=0;i<6;i++){double a=i*Math.PI/3;circ(cv,(float)(12+5*Math.cos(a)),(float)(12+5*Math.sin(a)),4);}break;
      case "plus": line(cv,12,5,12,19);line(cv,5,12,19,12);break;
      case "chevron": path(cv,6,9,12,15,18,9);break;
      case "chevron-up": path(cv,6,15,12,9,18,15);break;
      case "back": path(cv,15,6,9,12,15,18);break;
      case "stop": p.setStyle(Paint.Style.FILL);rect(cv,6,6,12,12,2);break; // filled rounded square (web stop)
      case "spark": spark(cv,12,12,9);break;
      case "wand": line(cv,5,19,15,9);path(cv,17,3,18,6,21,7,18,8,17,11,16,8,13,7,16,6,17,3);break;
      case "slash": line(cv,19,3,5,21);break;
      case "chat": path(cv,4,4,20,4,20,16,9,16,4,20,4,4);line(cv,8,8,16,8);line(cv,8,12,13,12);break;
      case "newchat": {
        q.reset();
        q.arcTo(u(1.3f),u(1.3f),u(22.7f),u(22.7f),-68f,-195f,true);
        q.quadTo(u(2),u(16.2f),u(5.3f),u(19.1f));
        q.lineTo(u(4.1f),u(22.2f));
        q.lineTo(u(8.3f),u(20.5f));
        q.arcTo(u(1.3f),u(1.3f),u(22.7f),u(22.7f),110f,-122f,false);
        cv.drawPath(q,p);
        line(cv,20,1,20,7);line(cv,17,4,23,4);
        p.setStyle(Paint.Style.FILL);
        circ(cv,7,12,1.1f);circ(cv,12,12,1.1f);circ(cv,17,12,1.1f);break; }
      case "sliders": line(cv,5,7,19,7);line(cv,5,12,19,12);line(cv,5,17,19,17);line(cv,8,5,8,9);line(cv,16,10,16,14);line(cv,10,15,10,19);break;
      case "log": rect(cv,3,4,18,16,3);path(cv,7,8,11,12,7,16);line(cv,14,16,17,16);break;
      case "storage": path(cv,4,7,20,7,20,20,4,20,4,7);path(cv,2,4,22,4,22,7,2,7,2,4);line(cv,9,11,15,11);break;
      case "key": circ(cv,8,15,5);line(cv,11.5f,11.5f,20,3);line(cv,16,7,19,10);line(cv,13.5f,9.5f,16,12);break;
      case "board": rect(cv,3,4,18,16,2);path(cv,7,14,10,10,13,12,17,7);break;
      case "robot": p.setStrokeWidth(u(1.9f));rect(cv,3,7,18,13,4);line(cv,12,3,12,7);line(cv,8,12,8.01f,12);line(cv,16,12,16.01f,12);line(cv,9,16,15,16);break;
      case "kaju": { // clear crystal avatar: faceted gem, smile, rainbow sparkle
        int old=color;
        q.reset();q.moveTo(u(12),u(2.5f));q.lineTo(u(18.5f),u(8));q.lineTo(u(15.5f),u(19.5f));q.lineTo(u(8.5f),u(19.5f));q.lineTo(u(5.5f),u(8));q.close();
        p.setStyle(Paint.Style.FILL);p.setColor(0xFFDFF6FF);cv.drawPath(q,p);
        q.reset();q.moveTo(u(12),u(2.5f));q.lineTo(u(18.5f),u(8));q.lineTo(u(12),u(10));q.close();p.setColor(0xFFFFD9EC);cv.drawPath(q,p);
        q.reset();q.moveTo(u(5.5f),u(8));q.lineTo(u(12),u(2.5f));q.lineTo(u(12),u(10));q.close();p.setColor(0xFFFFF3C4);cv.drawPath(q,p);
        q.reset();q.moveTo(u(12),u(10));q.lineTo(u(18.5f),u(8));q.lineTo(u(15.5f),u(19.5f));q.close();p.setColor(0xFFD9E8FF);cv.drawPath(q,p);
        p.setStyle(Paint.Style.STROKE);p.setColor(0xFF7FB6D9);p.setStrokeWidth(u(1.1f));
        path(cv,12,2.5f,18.5f,8,15.5f,19.5f,8.5f,19.5f,5.5f,8,12,2.5f);line(cv,5.5f,8,18.5f,8);line(cv,12,2.5f,12,10);line(cv,12,10,8.5f,19.5f);line(cv,12,10,15.5f,19.5f);
        p.setStyle(Paint.Style.FILL);p.setColor(0xFF263238);circ(cv,10,13,1f);circ(cv,14,13,1f);
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(u(1.2f));quad(cv,10.3f,15.3f,12,16.8f,13.7f,15.3f);
        p.setStyle(Paint.Style.FILL);p.setColor(0xFFFFB84D);spark(cv,19.5f,4.5f,2.6f);
        p.setColor(0xFFFF7BAC);spark(cv,4.8f,5.5f,1.8f);
        p.setColor(old); break; }
      case "lock": rect(cv,5,11,14,10,2);path(cv,8,11,8,7.5f,12,4,16,7.5f,16,11);break;
      case "unlock": rect(cv,5,11,14,10,2);path(cv,8,11,8,7.5f,12,4,15.5f,6.5f);break;
      case "minimap": rect(cv,3,5,18,14,2);rect(cv,12,11,6,5,1);break;
      case "search": circ(cv,10.5f,10.5f,6.5f);line(cv,15.5f,15.5f,20.5f,20.5f);break;
      case "pin": line(cv,12,17,12,21);path(cv,8,4,16,4,15,10,18,13,18,15,6,15,6,13,9,10,8,4);break;
      case "copy": rect(cv,9,9,11,11,2);path(cv,5,15,4,15,4,4,15,4,15,5);break;
      case "download": line(cv,12,4,12,15);path(cv,7.5f,10.5f,12,15,16.5f,10.5f);path(cv,4,17,4,20,20,20,20,17);break;
      default: circ(cv,12,12,8);
    }
  }
}
