"""Reads Overture layers straight from the public bucket, only the row groups that overlap the area."""
import sys, time, concurrent.futures as cf
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc
from pyarrow import fs
theme, typ, cols = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
X0,Y0,X1,Y1 = 17.72,59.28,18.75,59.64
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", connect_timeout=20, request_timeout=60)
base=f"overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}"
files=[f.path for f in s3.get_file_info(fs.FileSelector(base)) if f.path.endswith(".parquet")]
t=time.time()
def one(p):
    f=pq.ParquetFile(s3.open_input_file(p)); md=f.metadata
    idx={md.schema.column(i).path:i for i in range(md.num_columns)}
    keep=[]
    for g in range(md.num_row_groups):
        rg=md.row_group(g)
        st=lambda n: rg.column(idx["bbox."+n]).statistics
        if st("xmin").min<=X1 and st("xmax").max>=X0 and st("ymin").min<=Y1 and st("ymax").max>=Y0: keep.append(g)
    if not keep: return None
    tb=f.read_row_groups(keep, columns=cols+["bbox"])
    b=tb["bbox"].combine_chunks()
    m=pc.and_(pc.and_(pc.less(b.field("xmin"),X1),pc.greater(b.field("xmax"),X0)),pc.and_(pc.less(b.field("ymin"),Y1),pc.greater(b.field("ymax"),Y0)))
    return tb.filter(m)
with cf.ThreadPoolExecutor(24) as ex: parts=[x for x in ex.map(one, files) if x is not None and x.num_rows]
out=pa.concat_tables(parts, promote_options="permissive"); pq.write_table(out, f"{typ}.parquet")
print(typ, len(files), "files", out.num_rows, "rows", round(time.time()-t), "s", flush=True)
